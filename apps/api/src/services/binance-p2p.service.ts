import {
  calculateRouteMetrics,
  calculateZScoreFilteredAverage,
  truncDecimals,
  type CountryCode,
} from '@wcambios/domain';
import { getAllCountries, getAllRoutes } from '../repositories/rates.repo.ts';
import { getSystemStates, setSystemState } from '../repositories/history.repo.ts';
import {
  getBinanceRunDetail,
  putBinanceRunDetail,
  type BinanceAdDetailRow,
  type BinanceCountryDetailSnapshot,
  type BinanceDetailSource,
  type BinanceRunDetailSnapshot,
} from '../repositories/binance-detail-kv.repo.ts';
import type { AppBindings, CountryRow } from '../types.ts';

const BINANCE_P2P_URL = 'https://p2p.binance.com/bapi/c2c/v2/friendly/c2c/adv/search';
const VES_TOP5_PAY_TYPES = ['BANK', 'Banesco', 'Provincial', 'Mercantil'];
const APPS_SCRIPT_RELAY_RE = /^https:\/\/script\.google\.com\/macros\/s\//i;

export interface BinanceRelayOptions {
  relayUrl?: string;
  bcvRelayUrl?: string;
  relaySecret?: string;
  relayRegion?: string;
}

export function deriveBcvRelayUrl(env: Pick<AppBindings, 'BINANCE_RELAY_URL' | 'BCV_RELAY_URL'>): string | undefined {
  const explicit = env.BCV_RELAY_URL?.trim();
  if (explicit) return explicit;
  const binanceUrl = env.BINANCE_RELAY_URL?.trim();
  if (!binanceUrl) return undefined;
  if (/\/binance-relay\/?$/i.test(binanceUrl)) {
    return binanceUrl.replace(/\/binance-relay\/?$/i, '/bcv-relay');
  }
  return undefined;
}

export function getBinanceRelayOptions(
  env: Pick<AppBindings, 'BINANCE_RELAY_URL' | 'BCV_RELAY_URL' | 'BINANCE_RELAY_SECRET' | 'BINANCE_RELAY_REGION'>,
): BinanceRelayOptions {
  return {
    relayUrl: env.BINANCE_RELAY_URL,
    bcvRelayUrl: deriveBcvRelayUrl(env),
    relaySecret: env.BINANCE_RELAY_SECRET,
    relayRegion: env.BINANCE_RELAY_REGION,
  };
}

interface BinanceSearchAdv {
  adv?: {
    price?: string;
    surplusAmount?: string;
    tradableQuantity?: string;
    minSingleTransAmount?: string;
    maxSingleTransAmount?: string;
    asset?: string;
    fiatUnit?: string;
    tradeMethods?: Array<{ tradeMethodName?: string; identifier?: string }>;
  };
  advertiser?: {
    nickName?: string;
    userType?: string;
  };
}

interface BinanceSearchResponse {
  code?: string;
  message?: string;
  data?: BinanceSearchAdv[];
}

export interface P2PSyncFailure {
  code: CountryCode;
  name: string;
  side: 'BUY' | 'SELL';
  found: number;
  required: number;
  reason: string;
}

export class BinanceP2PSyncIncompleteError extends Error {
  public readonly failures: P2PSyncFailure[];

  constructor(failures: P2PSyncFailure[]) {
    const summary = failures
      .map((f) => `${f.name} ${f.side} (${f.found}/${f.required}: ${f.reason})`)
      .join('; ');
    super(`Sincronización Binance P2P cancelada (muestra incompleta): ${summary}. No se guardaron precios ni historial; repite la corrida.`);
    this.name = 'BinanceP2PSyncIncompleteError';
    this.failures = failures;
  }
}

export interface SyncBinanceOptions extends BinanceRelayOptions {
  interCountryDelayMs?: number;
  retryBaseDelayMs?: number;
  fetchFn?: typeof fetch;
  kv?: KVNamespace;
  source?: BinanceDetailSource;
  allowPartial?: boolean;
}

type ResolvedSyncOptions = {
  interCountryDelayMs: number;
  retryBaseDelayMs: number;
  fetchFn: typeof fetch;
} & BinanceRelayOptions;

async function postBinanceSearch(
  payload: Record<string, unknown>,
  fetchFn: typeof fetch,
  relayOpts?: BinanceRelayOptions,
): Promise<Response> {
  const relayUrl = relayOpts?.relayUrl?.trim();
  if (!relayUrl) {
    return fetchFn(BINANCE_P2P_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'User-Agent': 'Mozilla/5.0 (compatible; WCAMBIOS/2.0)',
      },
      body: JSON.stringify(payload),
    });
  }

  const relaySecret = relayOpts?.relaySecret?.trim() || '';
  if (APPS_SCRIPT_RELAY_RE.test(relayUrl)) {
    // En Google Apps Script el secreto viaja en el body JSON y se desempaqueta el status HTTP real
    const res = await fetchFn(relayUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ secret: relaySecret, payload }),
    });
    if (!res.ok) return res;
    const envelope = (await res.json()) as { status?: number; body?: string };
    const status = typeof envelope?.status === 'number' && envelope.status >= 200 ? envelope.status : 502;
    const rawBody = typeof envelope?.body === 'string' ? envelope.body : JSON.stringify(envelope ?? {});
    return new Response(rawBody, {
      status,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  if (relaySecret) {
    headers['x-relay-secret'] = relaySecret;
  }
  if (relayUrl.includes('.supabase.co')) {
    headers['x-region'] = relayOpts?.relayRegion?.trim() || 'sa-east-1';
  }

  return fetchFn(relayUrl, {
    method: 'POST',
    headers,
    body: JSON.stringify({ payload }),
  });
}

class NonRetryableBinanceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NonRetryableBinanceError';
  }
}

function isNonRetryableFetchError(err: unknown): boolean {
  if (err instanceof NonRetryableBinanceError) return true;
  if (err instanceof TypeError && /illegal invocation/i.test(err.message)) return true;
  return false;
}

const REQUIRED_ADS_PER_SIDE = 10;
const MAX_PAGE_RETRIES = 3;

function sleep(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getBinanceFiat(country: CountryRow): string {
  // Respetar siempre la moneda configurada en D1 / BD BINANCE (incluyendo PAB para Panamá)
  return country.currency_code;
}

function formatSantiagoTimestamp(date = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'America/Santiago',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  return formatter.format(date).replace(',', '');
}

async function fetchBinancePageAds(
  countryCode: CountryCode,
  fiat: string,
  tradeType: 'BUY' | 'SELL',
  payTypes: string[],
  page: number,
  minSendAmount: number,
  opts: ResolvedSyncOptions,
): Promise<{ ads: BinanceAdDetailRow[]; rawCount: number }> {
  const payload = {
    asset: 'USDT',
    fiat,
    page,
    rows: 20,
    payTypes,
    tradeType,
    status: 'ONLINE',
    ...(minSendAmount > 0 ? { transAmount: String(minSendAmount) } : {}),
  };

  // Desacoplar la función fetch para evitar vincular `this = opts` en WebIDL (workerd)
  const doFetch = opts.fetchFn;
  let lastError = 'Sin respuesta';
  for (let attempt = 0; attempt <= MAX_PAGE_RETRIES; attempt += 1) {
    try {
      const res = await postBinanceSearch(payload, doFetch, opts);

      if (res.status === 429 || res.status >= 500) {
        lastError = `HTTP ${res.status}`;
        if (attempt < MAX_PAGE_RETRIES) {
          await sleep(opts.retryBaseDelayMs * (attempt + 1));
          continue;
        }
        throw new Error(lastError);
      }

      if (!res.ok) {
        throw new NonRetryableBinanceError(`HTTP ${res.status}`);
      }

      const json = (await res.json()) as BinanceSearchResponse;
      if (json.code === '000003') {
        lastError = 'Binance rate limit (000003)';
        if (attempt < MAX_PAGE_RETRIES) {
          await sleep(opts.retryBaseDelayMs * (attempt + 1));
          continue;
        }
        throw new Error(lastError);
      }

      const rawItems = json.data || [];
      const ads: BinanceAdDetailRow[] = [];
      for (const item of rawItems) {
        const price = Number(item.adv?.price);
        const qtyRaw = item.adv?.surplusAmount ?? item.adv?.tradableQuantity;
        const qty = qtyRaw !== undefined ? Number(qtyRaw) : Number.NaN;
        const minSingle = Number(item.adv?.minSingleTransAmount ?? 0);
        const maxSingle = Number(item.adv?.maxSingleTransAmount ?? 0);
        if (!Number.isFinite(price) || price <= 0) continue;
        const equivalentUsd = Number((minSendAmount / price).toFixed(2));
        if (minSendAmount > 0) {
          if (Number.isFinite(minSingle) && minSingle > 0 && minSendAmount < minSingle) continue;
          if (Number.isFinite(maxSingle) && maxSingle > 0 && minSendAmount > maxSingle) continue;
          if (Number.isFinite(qty) && equivalentUsd > qty) continue;
        }
        const tradeMethods = (item.adv?.tradeMethods || [])
          .map((m) => m.tradeMethodName || m.identifier || '')
          .filter(Boolean)
          .join(', ');
        ads.push({
          position: 0,
          countryCode,
          side: tradeType,
          price,
          surplusAmount: Number.isFinite(qty) ? qty : 0,
          asset: item.adv?.asset || 'USDT',
          nickName: item.advertiser?.nickName || '',
          tradeMethods,
          isMerchant: item.advertiser?.userType === 'merchant',
          minSingleTransAmount: Number.isFinite(minSingle) ? minSingle : 0,
          maxSingleTransAmount: Number.isFinite(maxSingle) ? maxSingle : 0,
          fiatUnit: item.adv?.fiatUnit || fiat,
          equivalentUsd: Number.isFinite(equivalentUsd) ? equivalentUsd : 0,
          diffFromPrev: null,
          isOutlier: false,
        });
      }
      return { ads, rawCount: rawItems.length };
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'Error de red';
      if (isNonRetryableFetchError(err)) {
        throw err;
      }
      if (attempt < MAX_PAGE_RETRIES) {
        await sleep(opts.retryBaseDelayMs * (attempt + 1));
        continue;
      }
    }
  }
  throw new Error(lastError);
}

async function fetchCountrySideAds(
  country: CountryRow,
  tradeType: 'BUY' | 'SELL',
  opts: ResolvedSyncOptions,
): Promise<BinanceAdDetailRow[]> {
  const fiat = getBinanceFiat(country);
  const payTypes = country.p2p_pay_types
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  // Corte inmediato si página 1 ya reúne 10 válidos; si faltan, usa p2p_pages como respaldo completo
  const maxPages = Math.max(1, country.p2p_pages);
  const collected: BinanceAdDetailRow[] = [];
  for (let page = 1; page <= maxPages; page += 1) {
    const { ads, rawCount } = await fetchBinancePageAds(
      country.code,
      fiat,
      tradeType,
      payTypes,
      page,
      country.min_send_amount,
      opts,
    );
    collected.push(...ads);
    if (collected.length >= REQUIRED_ADS_PER_SIDE || rawCount === 0) break;
  }

  return collected.slice(0, REQUIRED_ADS_PER_SIDE).map((ad, idx, arr) => ({
    ...ad,
    position: idx + 1,
    // Fórmula exacta de BD BINANCE: precioFilaAnterior - precioActual (null en la fila #1)
    diffFromPrev: idx === 0 ? null : Number((arr[idx - 1].price - ad.price).toFixed(4)),
  }));
}

export interface VesParallelProbeResult {
  rate: number | null;
  source: 'binance' | 'none';
  status?: number;
  error?: string;
}

export async function fetchVesTop5ParallelDetailed(
  options?: BinanceRelayOptions & { fetchFn?: typeof fetch },
): Promise<VesParallelProbeResult> {
  try {
    const fetchFn = options?.fetchFn ?? ((input, init) => globalThis.fetch(input, init));
    const res = await postBinanceSearch(
      {
        asset: 'USDT',
        fiat: 'VES',
        merchantCheck: false,
        page: 1,
        payTypes: VES_TOP5_PAY_TYPES,
        publisherType: null,
        rows: 10,
        tradeType: 'BUY',
      },
      fetchFn,
      options,
    );
    if (!res.ok) {
      return { rate: null, source: 'none', status: res.status, error: `HTTP ${res.status}` };
    }
    const json = (await res.json()) as BinanceSearchResponse;
    if (json.code === '000003') {
      return { rate: null, source: 'none', error: 'Binance rate limit (000003)' };
    }
    const prices = (json.data || [])
      .map((item) => Number(item.adv?.price))
      .filter((p) => Number.isFinite(p) && p > 0)
      .slice(0, 5);
    if (prices.length === 0) {
      return { rate: null, source: 'none', error: 'Sin anuncios válidos en Binance P2P (VES Top-5)' };
    }
    const avg = prices.reduce((a, b) => a + b, 0) / prices.length;
    return { rate: truncDecimals(avg, 2), source: 'binance' };
  } catch (err) {
    return {
      rate: null,
      source: 'none',
      error: err instanceof Error ? err.message : 'Error consultando Binance P2P (VES Top-5)',
    };
  }
}

export async function fetchVesTop5Parallel(
  options?: BinanceRelayOptions & { fetchFn?: typeof fetch },
): Promise<number | null> {
  const res = await fetchVesTop5ParallelDetailed(options);
  return res.rate;
}

export interface P2PSyncCountryReport {
  code: CountryCode;
  buyAvg: number | null;
  sellAvg: number | null;
  buySampleCount: number;
  sellSampleCount: number;
  buyOutliers: number[];
  sellOutliers: number[];
}

export interface PartialCountryInfo {
  code: CountryCode;
  name: string;
  fiat: string;
  buySampleCount: number;
  sellSampleCount: number;
  buyRequired: number;
  sellRequired: number;
  buyPrev: number | null;
  sellPrev: number | null;
  buyCandidateAvg: number | null;
  sellCandidateAvg: number | null;
  buyOutliers: number[];
  sellOutliers: number[];
  buyError?: string;
  sellError?: string;
  canAccept: boolean;
}

export interface SyncBinanceResult {
  batchId: string;
  reports: P2PSyncCountryReport[];
  updatedCountries: number;
  partialCountries: PartialCountryInfo[];
  failures: P2PSyncFailure[];
  detail: BinanceRunDetailSnapshot;
}

export async function syncBinanceP2P(
  db: D1Database,
  options: SyncBinanceOptions = {},
): Promise<SyncBinanceResult> {
  const source: BinanceDetailSource = options.source === 'unstable' ? 'unstable' : 'manual';
  const allowPartial = options.allowPartial === true;
  const resolvedOpts: ResolvedSyncOptions = {
    interCountryDelayMs: options.interCountryDelayMs ?? 150,
    retryBaseDelayMs: options.retryBaseDelayMs ?? 800,
    fetchFn: options.fetchFn ?? ((input, init) => globalThis.fetch(input, init)),
    relayUrl: options.relayUrl,
    relaySecret: options.relaySecret,
    relayRegion: options.relayRegion,
  };

  const countries = await getAllCountries(db);
  const activeCountries = countries.filter((c) => c.p2p_pages > 0 && c.p2p_pay_types.trim().length > 0);
  const states = await getSystemStates(db);
  const prevTimestamp = states.last_p2p_sync_at || '';
  const now = Date.now();
  const startedAt = formatSantiagoTimestamp(new Date(now));
  const batchId = crypto.randomUUID();

  // Concurrencia controlada: 1 país por vez (BUY + SELL en paralelo) con pausa breve para evitar HTTP 429
  const fetched: Array<{
    country: CountryRow;
    buyAds: BinanceAdDetailRow[];
    sellAds: BinanceAdDetailRow[];
    buyError?: string;
    sellError?: string;
  }> = [];

  for (let idx = 0; idx < activeCountries.length; idx += 1) {
    const country = activeCountries[idx];
    const [buyRes, sellRes] = await Promise.allSettled([
      fetchCountrySideAds(country, 'BUY', resolvedOpts),
      fetchCountrySideAds(country, 'SELL', resolvedOpts),
    ]);
    fetched.push({
      country,
      buyAds: buyRes.status === 'fulfilled' ? buyRes.value : [],
      sellAds: sellRes.status === 'fulfilled' ? sellRes.value : [],
      buyError: buyRes.status === 'rejected' ? (buyRes.reason instanceof Error ? buyRes.reason.message : 'Error BUY') : undefined,
      sellError: sellRes.status === 'rejected' ? (sellRes.reason instanceof Error ? sellRes.reason.message : 'Error SELL') : undefined,
    });
    if (idx < activeCountries.length - 1) {
      await sleep(resolvedOpts.interCountryDelayMs);
    }
  }

  const endMs = Date.now();
  const finishedAt = formatSantiagoTimestamp(new Date(endMs));
  const durationSec = Number(((endMs - now) / 1000).toFixed(3));

  const failures: P2PSyncFailure[] = [];
  const statements: D1PreparedStatement[] = [];
  const reports: P2PSyncCountryReport[] = [];
  const partialCountries: PartialCountryInfo[] = [];
  const detailCountries: BinanceCountryDetailSnapshot[] = [];

  for (const { country, buyAds, sellAds, buyError, sellError } of fetched) {
    const buyRaw = buyAds.map((a) => a.price);
    const sellRaw = sellAds.map((a) => a.price);
    const buyZ = calculateZScoreFilteredAverage(buyRaw, country.p2p_sigma, country.p2p_decimals);
    const sellZ = calculateZScoreFilteredAverage(sellRaw, country.p2p_sigma, country.p2p_decimals);
    const buyOutlierSet = new Set(buyZ.excludedIndices);
    const sellOutlierSet = new Set(sellZ.excludedIndices);
    const taggedBuyAds = buyAds.map((ad, idx) => ({ ...ad, isOutlier: buyOutlierSet.has(idx) }));
    const taggedSellAds = sellAds.map((ad, idx) => ({ ...ad, isOutlier: sellOutlierSet.has(idx) }));

    const buyIncomplete = Boolean(buyError) || buyRaw.length < REQUIRED_ADS_PER_SIDE || buyZ.average === null;
    const sellIncomplete = Boolean(sellError) || sellRaw.length < REQUIRED_ADS_PER_SIDE || sellZ.average === null;

    if (buyIncomplete) {
      failures.push({
        code: country.code,
        name: country.name,
        side: 'BUY',
        found: buyRaw.length,
        required: REQUIRED_ADS_PER_SIDE,
        reason: buyError || (buyRaw.length < REQUIRED_ADS_PER_SIDE ? 'muestra insuficiente' : 'Z-Score sin valores'),
      });
    }

    if (sellIncomplete) {
      failures.push({
        code: country.code,
        name: country.name,
        side: 'SELL',
        found: sellRaw.length,
        required: REQUIRED_ADS_PER_SIDE,
        reason: sellError || (sellRaw.length < REQUIRED_ADS_PER_SIDE ? 'muestra insuficiente' : 'Z-Score sin valores'),
      });
    }

    const isComplete = !buyIncomplete && !sellIncomplete && buyZ.average !== null && sellZ.average !== null;
    const buyPrev = country.p2p_buy_current;
    const sellPrev = country.p2p_sell_current;

    if (!isComplete) {
      const canAccept = buyZ.average !== null && sellZ.average !== null;
      partialCountries.push({
        code: country.code,
        name: country.name,
        fiat: getBinanceFiat(country),
        buySampleCount: buyRaw.length,
        sellSampleCount: sellRaw.length,
        buyRequired: REQUIRED_ADS_PER_SIDE,
        sellRequired: REQUIRED_ADS_PER_SIDE,
        buyPrev,
        sellPrev,
        buyCandidateAvg: buyZ.average,
        sellCandidateAvg: sellZ.average,
        buyOutliers: buyZ.excluded,
        sellOutliers: sellZ.excluded,
        buyError,
        sellError,
        canAccept,
      });

      detailCountries.push({
        code: country.code,
        name: country.name,
        fiat: getBinanceFiat(country),
        minSendAmount: country.min_send_amount,
        p2pPages: country.p2p_pages,
        p2pSigma: country.p2p_sigma,
        p2pDecimals: country.p2p_decimals,
        buyPrev,
        buyNew: null,
        buyCandidateAvg: buyZ.average,
        buySampleCount: buyRaw.length,
        buyOutliers: buyZ.excluded,
        buyError,
        sellPrev,
        sellNew: null,
        sellCandidateAvg: sellZ.average,
        sellSampleCount: sellRaw.length,
        sellOutliers: sellZ.excluded,
        sellError,
        status: source === 'unstable' ? 'kept_previous' : 'partial',
        buyAds: taggedBuyAds,
        sellAds: taggedSellAds,
      });
      continue;
    }

    const newBuy = buyZ.average!;
    const newSell = sellZ.average!;
    const usdtBuy = Number((newBuy + country.usdt_spread).toFixed(4));
    const usdtSell = Number(Math.max(0.0001, newSell - country.usdt_spread).toFixed(4));

    statements.push(
      db
        .prepare(
          `UPDATE countries SET
            p2p_buy_prev = ?,
            p2p_buy_current = ?,
            p2p_sell_prev = ?,
            p2p_sell_current = ?,
            usdt_buy_price = ?,
            usdt_sell_price = ?,
            updated_at = ?
          WHERE code = ?`,
        )
        .bind(buyPrev, newBuy, sellPrev, newSell, usdtBuy, usdtSell, now, country.code),
    );

    const buyDiff = buyPrev !== null ? buyPrev - newBuy : null;
    const buyDiffPct = buyDiff !== null && buyPrev ? buyDiff / buyPrev : null;
    const sellDiff = sellPrev !== null ? newSell - sellPrev : null;
    const sellDiffPct = sellDiff !== null && sellPrev ? sellDiff / sellPrev : null;

    statements.push(
      db
        .prepare(
          `INSERT INTO p2p_history (
            batch_id, country_code,
            buy_prev, buy_new, buy_diff, buy_diff_pct, buy_outliers_text,
            sell_prev, sell_new, sell_diff, sell_diff_pct, sell_outliers_text,
            prev_timestamp, new_timestamp, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          batchId,
          country.code,
          buyPrev,
          newBuy,
          buyDiff,
          buyDiffPct,
          buyZ.excluded.join(', '),
          sellPrev,
          newSell,
          sellDiff,
          sellDiffPct,
          sellZ.excluded.join(', '),
          prevTimestamp,
          startedAt,
          now,
        ),
    );

    reports.push({
      code: country.code,
      buyAvg: newBuy,
      sellAvg: newSell,
      buySampleCount: buyRaw.length,
      sellSampleCount: sellRaw.length,
      buyOutliers: buyZ.excluded,
      sellOutliers: sellZ.excluded,
    });

    detailCountries.push({
      code: country.code,
      name: country.name,
      fiat: getBinanceFiat(country),
      minSendAmount: country.min_send_amount,
      p2pPages: country.p2p_pages,
      p2pSigma: country.p2p_sigma,
      p2pDecimals: country.p2p_decimals,
      buyPrev,
      buyNew: newBuy,
      buyCandidateAvg: newBuy,
      buySampleCount: buyRaw.length,
      buyOutliers: buyZ.excluded,
      sellPrev,
      sellNew: newSell,
      sellCandidateAvg: newSell,
      sellSampleCount: sellRaw.length,
      sellOutliers: sellZ.excluded,
      status: 'complete',
      buyAds: taggedBuyAds,
      sellAds: taggedSellAds,
    });
  }

  const detail: BinanceRunDetailSnapshot = {
    source,
    batchId,
    startedAt,
    finishedAt,
    durationSec,
    createdAt: now,
    prevTimestamp,
    countries: detailCountries,
  };

  // Regla estricta cuando allowPartial es false (mantiene compatibilidad con pruebas previas)
  if (!allowPartial && failures.length > 0) {
    throw new BinanceP2PSyncIncompleteError(failures);
  }

  if (statements.length > 0) {
    await db.batch(statements);
    await setSystemState(db, 'last_p2p_sync_at', startedAt, now);
    await recalculateRoutesFromD1(db, now);
  }

  await putBinanceRunDetail(options.kv, source, detail);

  return {
    batchId,
    reports,
    updatedCountries: reports.length,
    partialCountries,
    failures,
    detail,
  };
}

export async function resolvePartialBinanceSync(
  db: D1Database,
  kv: KVNamespace | undefined,
  decisions: Array<{ code: CountryCode; action: 'accept' | 'keep_previous' }>,
): Promise<{ appliedCountries: number; detail: BinanceRunDetailSnapshot | null }> {
  const detail = await getBinanceRunDetail(kv, 'manual');
  if (!detail) {
    return { appliedCountries: 0, detail: null };
  }

  const countries = await getAllCountries(db);
  const countryMap = new Map(countries.map((c) => [c.code, c]));
  const decisionMap = new Map(decisions.map((d) => [d.code, d.action]));
  const statements: D1PreparedStatement[] = [];
  const now = Date.now();
  let appliedCountries = 0;

  const updatedDetailCountries = detail.countries.map((entry) => {
    const action = decisionMap.get(entry.code);
    if (!action || entry.status !== 'partial') return entry;

    if (action === 'keep_previous') {
      return { ...entry, status: 'kept_previous' as const };
    }

    const country = countryMap.get(entry.code);
    if (!country || entry.buyCandidateAvg === null || entry.sellCandidateAvg === null) {
      return { ...entry, status: 'kept_previous' as const };
    }

    const newBuy = entry.buyCandidateAvg;
    const newSell = entry.sellCandidateAvg;
    const buyPrev = country.p2p_buy_current;
    const sellPrev = country.p2p_sell_current;
    const usdtBuy = Number((newBuy + country.usdt_spread).toFixed(4));
    const usdtSell = Number(Math.max(0.0001, newSell - country.usdt_spread).toFixed(4));

    statements.push(
      db
        .prepare(
          `UPDATE countries SET
            p2p_buy_prev = ?,
            p2p_buy_current = ?,
            p2p_sell_prev = ?,
            p2p_sell_current = ?,
            usdt_buy_price = ?,
            usdt_sell_price = ?,
            updated_at = ?
          WHERE code = ?`,
        )
        .bind(buyPrev, newBuy, sellPrev, newSell, usdtBuy, usdtSell, now, country.code),
    );

    const buyDiff = buyPrev !== null ? buyPrev - newBuy : null;
    const buyDiffPct = buyDiff !== null && buyPrev ? buyDiff / buyPrev : null;
    const sellDiff = sellPrev !== null ? newSell - sellPrev : null;
    const sellDiffPct = sellDiff !== null && sellPrev ? sellDiff / sellPrev : null;

    statements.push(
      db
        .prepare(
          `INSERT INTO p2p_history (
            batch_id, country_code,
            buy_prev, buy_new, buy_diff, buy_diff_pct, buy_outliers_text,
            sell_prev, sell_new, sell_diff, sell_diff_pct, sell_outliers_text,
            prev_timestamp, new_timestamp, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          detail.batchId,
          country.code,
          buyPrev,
          newBuy,
          buyDiff,
          buyDiffPct,
          entry.buyOutliers.join(', '),
          sellPrev,
          newSell,
          sellDiff,
          sellDiffPct,
          entry.sellOutliers.join(', '),
          detail.prevTimestamp,
          detail.startedAt,
          detail.createdAt,
        ),
    );

    appliedCountries += 1;
    return {
      ...entry,
      buyNew: newBuy,
      sellNew: newSell,
      status: 'accepted_partial' as const,
    };
  });

  if (statements.length > 0) {
    await db.batch(statements);
    await recalculateRoutesFromD1(db, now);
    await setSystemState(db, 'last_p2p_sync_at', detail.startedAt, now);
  }

  const nextDetail: BinanceRunDetailSnapshot = {
    ...detail,
    countries: updatedDetailCountries,
  };
  await putBinanceRunDetail(kv, 'manual', nextDetail);

  return { appliedCountries, detail: nextDetail };
}

export async function recalculateRoutesFromD1(db: D1Database, now = Date.now()): Promise<number> {
  const [countries, routes] = await Promise.all([getAllCountries(db), getAllRoutes(db)]);
  const countryMap = new Map(countries.map((c) => [c.code, c]));
  const statements: D1PreparedStatement[] = [];

  for (const route of routes) {
    const origin = countryMap.get(route.origin_code);
    const dest = countryMap.get(route.dest_code);
    if (!origin || !dest || !origin.usdt_buy_price || !dest.usdt_sell_price) continue;

    const metrics = calculateRouteMetrics({
      originCode: route.origin_code,
      destCode: route.dest_code,
      originMinSend: origin.min_send_amount,
      originUsdtBuy: origin.usdt_buy_price,
      destUsdtSell: dest.usdt_sell_price,
      generalProfitPct: origin.general_profit_pct,
      individualProfitPct: route.individual_profit_pct,
      decimals: route.decimals,
      manualRate: route.manual_rate,
      calcMode: route.calc_mode,
    });

    statements.push(
      db
        .prepare(
          `UPDATE exchange_routes
           SET auto_rate = ?, draft_rate = ?, effective_profit_pct = ?, updated_at = ?
           WHERE id = ?`,
        )
        .bind(metrics.autoRate, metrics.draftRate, metrics.effectiveProfitPct, now, route.id),
    );
  }

  if (statements.length > 0) {
    await db.batch(statements);
  }
  return statements.length;
}
