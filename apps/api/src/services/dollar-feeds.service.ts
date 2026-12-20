import { truncDecimals } from '@wcambios/domain';
import { getAllReferenceDollars } from '../repositories/rates.repo.ts';
import { fetchVesTop5ParallelDetailed, type BinanceRelayOptions } from './binance-p2p.service.ts';

export interface DollarRefreshWarning {
  countryCode: 'VE';
  source: string;
  status?: number;
  detail: string;
  fallbackApplied: string;
}

export interface RefreshReferenceDollarsResult {
  rates: Record<string, { parallel: number; official: number; euro: number }>;
  warnings: DollarRefreshWarning[];
}

interface BcvPairResult {
  usd: number | null;
  eur: number | null;
  status?: number;
  error?: string;
  attempted: boolean;
}

function toPositiveNumber(val: unknown): number | null {
  const num = Number(val);
  return typeof num === 'number' && Number.isFinite(num) && num > 0 ? num : null;
}

async function fetchJsonNumber(
  url: string,
  extractor: (data: unknown) => number | null,
  fetchFn: typeof fetch,
): Promise<number | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetchFn(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = await res.json();
    return toPositiveNumber(extractor(data));
  } catch {
    return null;
  }
}

const BCV_DIRECT_URL = 'https://www.bcv.org.ve/';
const BCV_BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function extractBcvBlockValue(html: string, id: 'dolar' | 'euro'): number | null {
  const idMatch = html.match(new RegExp(`id=["']${id}["']`, 'i'));
  if (!idMatch || idMatch.index === undefined) return null;
  const start = idMatch.index;
  const tail = html.slice(start, start + 1500);
  const nextIdOffset = tail.slice(10).search(/\bid=["'][^"']+["']/i);
  const block = nextIdOffset >= 0 ? tail.slice(0, nextIdOffset + 10) : tail;

  const strongMatch = block.match(/<strong[^>]*>\s*([0-9.,]+)\s*<\/strong>/i);
  const raw = strongMatch?.[1]?.trim();
  if (!raw) return null;

  return toPositiveNumber(raw.replace(/\./g, '').replace(',', '.'));
}

async function fetchBcvDirectHtmlDetailed(fetchFn: typeof fetch): Promise<BcvPairResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetchFn(BCV_DIRECT_URL, {
      method: 'GET',
      headers: {
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'es-VE,es;q=0.9',
        'User-Agent': BCV_BROWSER_UA,
      },
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) {
      return {
        usd: null,
        eur: null,
        status: res.status,
        error: `HTTP ${res.status}`,
        attempted: true,
      };
    }

    const html = await res.text();
    const usd = extractBcvBlockValue(html, 'dolar');
    const eur = extractBcvBlockValue(html, 'euro');
    if (usd === null && eur === null) {
      return {
        usd: null,
        eur: null,
        status: res.status,
        error: 'No se encontraron los bloques #dolar/#euro en bcv.org.ve',
        attempted: true,
      };
    }
    return { usd, eur, attempted: true };
  } catch (err) {
    clearTimeout(timer);
    return {
      usd: null,
      eur: null,
      error: err instanceof Error ? err.message : 'Error de red consultando bcv.org.ve',
      attempted: true,
    };
  }
}

async function fetchBcvViaRelayDetailed(
  relayOptions: BinanceRelayOptions | undefined,
  fetchFn: typeof fetch,
): Promise<BcvPairResult> {
  const bcvRelayUrl = relayOptions?.bcvRelayUrl?.trim();
  if (!bcvRelayUrl) {
    // En entorno local sin relay configurado, consultar https://www.bcv.org.ve/ directamente antes de los fallbacks JSON
    return fetchBcvDirectHtmlDetailed(fetchFn);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    };
    const relaySecret = relayOptions?.relaySecret?.trim();
    if (relaySecret) headers['x-relay-secret'] = relaySecret;
    const relayRegion = relayOptions?.relayRegion?.trim();
    if (relayRegion) headers['x-relay-region'] = relayRegion;

    const res = await fetchFn(bcvRelayUrl, {
      method: 'POST',
      headers,
      body: '{}',
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) {
      return {
        usd: null,
        eur: null,
        status: res.status,
        error: `HTTP ${res.status}`,
        attempted: true,
      };
    }

    const body = (await res.json()) as {
      ok?: boolean;
      usd?: unknown;
      eur?: unknown;
      error?: string;
      upstreamStatus?: number;
    };
    const usd = toPositiveNumber(body?.usd);
    const eur = toPositiveNumber(body?.eur);
    if (usd === null && eur === null) {
      return {
        usd: null,
        eur: null,
        status: body?.upstreamStatus,
        error: body?.error || 'Respuesta sin tasas válidas desde bcv.org.ve',
        attempted: true,
      };
    }

    return { usd, eur, attempted: true };
  } catch (err) {
    clearTimeout(timer);
    return {
      usd: null,
      eur: null,
      error: err instanceof Error ? err.message : 'Error de red en bcv-relay',
      attempted: true,
    };
  }
}

async function fetchDolarVzlaCurrent(fetchFn: typeof fetch): Promise<{ usd: number | null; eur: number | null }> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetchFn('https://rates.dolarvzla.com/bcv/current.json', {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return { usd: null, eur: null };
    const data = (await res.json()) as { current?: { usd?: unknown; eur?: unknown } };
    return {
      usd: toPositiveNumber(data?.current?.usd),
      eur: toPositiveNumber(data?.current?.eur),
    };
  } catch {
    return { usd: null, eur: null };
  }
}

function resolveCascadeRate(
  candidates: Array<{ value: number | null; sourceLabel: string }>,
): { rate: number | null; source?: string } {
  for (const c of candidates) {
    if (c.value !== null) {
      return { rate: truncDecimals(c.value, 2), source: c.sourceLabel };
    }
  }
  return { rate: null };
}

export async function refreshReferenceDollars(
  db: D1Database,
  relayOptions?: BinanceRelayOptions & { fetchFn?: typeof fetch },
): Promise<RefreshReferenceDollarsResult> {
  const existing = await getAllReferenceDollars(db);
  const byCountry = new Map(existing.map((r) => [r.country_code, r]));
  const fetchFn = relayOptions?.fetchFn ?? ((input, init) => globalThis.fetch(input, init));

  const [
    bcvRelayRes,
    dolarVzlaRes,
    veDolarApiBcv,
    veDolarApiEuro,
    veParaleloRes,
    veParaleloApi,
    coTrm,
    arBlue,
    arOficial,
    clUsd,
    pePen,
  ] = await Promise.all([
    fetchBcvViaRelayDetailed(relayOptions, fetchFn),
    fetchDolarVzlaCurrent(fetchFn),
    fetchJsonNumber('https://ve.dolarapi.com/v1/dolares/oficial', (d) => Number((d as { promedio?: number })?.promedio), fetchFn),
    fetchJsonNumber('https://ve.dolarapi.com/v1/euros/oficial', (d) => Number((d as { promedio?: number })?.promedio), fetchFn),
    fetchVesTop5ParallelDetailed(relayOptions),
    fetchJsonNumber('https://ve.dolarapi.com/v1/dolares/paralelo', (d) => Number((d as { promedio?: number })?.promedio), fetchFn),
    fetchJsonNumber('https://co.dolarapi.com/v1/trm', (d) => Number((d as { valor?: number })?.valor), fetchFn),
    fetchJsonNumber('https://dolarapi.com/v1/dolares/blue', (d) => Number((d as { venta?: number })?.venta), fetchFn),
    fetchJsonNumber('https://dolarapi.com/v1/dolares/oficial', (d) => Number((d as { venta?: number })?.venta), fetchFn),
    fetchJsonNumber(
      'https://cl.dolarapi.com/v1/cotizaciones/usd',
      (d) => {
        const obj = d as { venta?: number; ultimoCierre?: number; compra?: number };
        return Number(obj?.venta || obj?.ultimoCierre || obj?.compra);
      },
      fetchFn,
    ),
    fetchJsonNumber('https://open.er-api.com/v6/latest/USD', (d) => Number((d as { rates?: { PEN?: number } })?.rates?.PEN), fetchFn),
  ]);

  const now = Date.now();
  const warnings: DollarRefreshWarning[] = [];
  const veRow = byCountry.get('VE');
  let veParallelRate: number | null = null;
  let veParallelSource: string | undefined;
  let veOfficialRate: number | null = null;
  let veOfficialSource: string | undefined;
  let veEuroRate: number | null = null;
  let veEuroSource: string | undefined;

  if (!veRow || veRow.manual_override !== 1) {
    if (veParaleloRes.rate !== null) {
      veParallelRate = veParaleloRes.rate;
      veParallelSource = 'Paralelo (Binance)';
    } else {
      veParallelRate = veParaleloApi;
      veParallelSource =
        veParaleloApi !== null
          ? 'Paralelo (Monitor)'
          : veRow?.parallel_source === 'Monitor dólar'
            ? 'Paralelo (Monitor)'
            : veRow?.parallel_source;
      warnings.push({
        countryCode: 'VE',
        source: 'Binance P2P (Paralelo VE Top-5)',
        status: veParaleloRes.status,
        detail: veParaleloRes.error || 'Sin respuesta válida de Binance P2P',
        fallbackApplied: veParaleloApi !== null ? 'Paralelo (Monitor)' : 'Último valor guardado',
      });
    }

    const officialResolved = resolveCascadeRate([
      { value: bcvRelayRes.usd, sourceLabel: 'BCV (Web)' },
      { value: dolarVzlaRes.usd, sourceLabel: 'BCV (DolarVzla)' },
      { value: veDolarApiBcv, sourceLabel: 'BCV (DolarApi)' },
    ]);
    veOfficialRate = officialResolved.rate;
    veOfficialSource = officialResolved.source ?? veRow?.official_source;

    const euroResolved = resolveCascadeRate([
      { value: bcvRelayRes.eur, sourceLabel: 'Euro BCV (Web)' },
      { value: dolarVzlaRes.eur, sourceLabel: 'Euro (DolarVzla)' },
      { value: veDolarApiEuro, sourceLabel: 'Euro (DolarApi)' },
    ]);
    veEuroRate = euroResolved.rate;
    veEuroSource = euroResolved.source ?? veRow?.euro_source;

    if (bcvRelayRes.attempted && (bcvRelayRes.usd === null || bcvRelayRes.eur === null)) {
      const bothMissing = bcvRelayRes.usd === null && bcvRelayRes.eur === null;
      const appliedLabels = bothMissing
        ? [officialResolved.source || 'Último valor guardado', euroResolved.source || 'Último valor guardado']
        : bcvRelayRes.usd === null
          ? [officialResolved.source || 'Último valor guardado']
          : [euroResolved.source || 'Último valor guardado'];
      warnings.push({
        countryCode: 'VE',
        source: bothMissing
          ? 'BCV Web (bcv.org.ve vía Supabase)'
          : bcvRelayRes.usd === null
            ? 'BCV Web USD (bcv.org.ve vía Supabase)'
            : 'Euro BCV Web (bcv.org.ve vía Supabase)',
        status: bcvRelayRes.status,
        detail: bcvRelayRes.error || 'Sin respuesta válida desde bcv.org.ve',
        fallbackApplied: [...new Set(appliedLabels)].join(' / '),
      });
    }
  }

  const updates: Array<{
    code: 'VE' | 'CO' | 'AR' | 'CL' | 'PE';
    parallel: number | null;
    official: number | null;
    euro: number | null;
    parallelSource?: string;
    officialSource?: string;
    euroSource?: string;
  }> = [
    {
      code: 'VE',
      parallel: veParallelRate,
      official: veOfficialRate,
      euro: veEuroRate,
      parallelSource: veParallelSource,
      officialSource: veOfficialSource,
      euroSource: veEuroSource,
    },
    {
      code: 'CO',
      parallel: coTrm !== null ? truncDecimals(coTrm, 2) : null,
      official: coTrm !== null ? truncDecimals(coTrm, 2) : null,
      euro: null,
    },
    { code: 'AR', parallel: arBlue, official: arOficial, euro: null },
    { code: 'CL', parallel: clUsd, official: clUsd, euro: null },
    {
      code: 'PE',
      parallel: pePen !== null ? truncDecimals(pePen, 4) : null,
      official: pePen !== null ? truncDecimals(pePen, 4) : null,
      euro: null,
    },
  ];

  const statements: D1PreparedStatement[] = [];
  const result: Record<string, { parallel: number; official: number; euro: number }> = {};

  for (const row of existing) {
    result[row.country_code] = {
      parallel: row.parallel_rate,
      official: row.official_rate,
      euro: row.euro_rate ?? 0,
    };
  }

  for (const upd of updates) {
    const current = byCountry.get(upd.code);
    if (!current || current.manual_override === 1) continue;

    const nextParallel = upd.parallel ?? current.parallel_rate;
    const nextOfficial = upd.official ?? current.official_rate;
    const nextEuro = upd.euro ?? (current.euro_rate ?? 0);
    const nextParallelSource = upd.parallelSource ?? current.parallel_source;
    const nextOfficialSource = upd.officialSource ?? current.official_source;
    const nextEuroSource = upd.euroSource ?? (current.euro_source || 'Euro BCV');
    result[upd.code] = { parallel: nextParallel, official: nextOfficial, euro: nextEuro };

    if (
      nextParallel !== current.parallel_rate ||
      nextOfficial !== current.official_rate ||
      nextEuro !== (current.euro_rate ?? 0) ||
      nextParallelSource !== current.parallel_source ||
      nextOfficialSource !== current.official_source ||
      nextEuroSource !== (current.euro_source || 'Euro BCV')
    ) {
      statements.push(
        db
          .prepare(
            'UPDATE reference_dollars SET parallel_rate = ?, official_rate = ?, euro_rate = ?, parallel_source = ?, official_source = ?, euro_source = ?, updated_at = ? WHERE country_code = ?',
          )
          .bind(
            nextParallel,
            nextOfficial,
            nextEuro,
            nextParallelSource,
            nextOfficialSource,
            nextEuroSource,
            now,
            upd.code,
          ),
      );
    }
  }

  if (statements.length > 0) {
    await db.batch(statements);
  }

  return { rates: result, warnings };
}
