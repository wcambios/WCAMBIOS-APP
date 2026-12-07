import {
  calculateRouteMetrics,
  calculateZScoreFilteredAverage,
  truncDecimals,
  type CountryCode,
} from '@wcambios/domain';
import { getAllCountries, getAllRoutes } from '../repositories/rates.repo.ts';
import { getSystemStates, setSystemState } from '../repositories/history.repo.ts';
import type { CountryRow } from '../types.ts';

const BINANCE_P2P_URL = 'https://p2p.binance.com/bapi/c2c/v2/friendly/c2c/portal/search';
const VES_TOP5_PAY_TYPES = ['BANK', 'Banesco', 'Provincial', 'Mercantil'];

interface BinanceSearchAdv {
  adv?: {
    price?: string;
    surplusAmount?: string;
    tradableQuantity?: string;
  };
}

interface BinanceSearchResponse {
  data?: BinanceSearchAdv[];
}

function getBinanceFiat(country: CountryRow): string {
  if (country.code === 'PA') return 'USD';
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

async function fetchBinancePagePrices(
  fiat: string,
  tradeType: 'BUY' | 'SELL',
  payTypes: string[],
  page: number,
  minSendAmount: number,
): Promise<number[]> {
  try {
    const res = await fetch(BINANCE_P2P_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'User-Agent': 'Mozilla/5.0 (compatible; WCAMBIOS/2.0)',
      },
      body: JSON.stringify({
        asset: 'USDT',
        fiat,
        merchantCheck: false,
        page,
        payTypes,
        publisherType: null,
        rows: 20,
        tradeType,
      }),
    });
    if (!res.ok) return [];
    const json = (await res.json()) as BinanceSearchResponse;
    const prices: number[] = [];
    for (const item of json.data || []) {
      const price = Number(item.adv?.price);
      const qty = Number(item.adv?.surplusAmount ?? item.adv?.tradableQuantity ?? 0);
      if (!Number.isFinite(price) || price <= 0) continue;
      if (qty > 0 && minSendAmount > 0 && qty * price < minSendAmount) continue;
      prices.push(price);
    }
    return prices;
  } catch {
    return [];
  }
}

async function fetchCountrySidePrices(country: CountryRow, tradeType: 'BUY' | 'SELL'): Promise<number[]> {
  const fiat = getBinanceFiat(country);
  const payTypes = country.p2p_pay_types
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  // Page 1 fetched first; fetch page 2 only if fewer than 12 valid ads (keeps total subrequests within Worker limits).
  const page1 = await fetchBinancePagePrices(fiat, tradeType, payTypes, 1, country.min_send_amount);
  if (page1.length >= 12 || country.p2p_pages <= 1) {
    return page1;
  }
  const page2 = await fetchBinancePagePrices(fiat, tradeType, payTypes, 2, country.min_send_amount);
  return [...page1, ...page2];
}

export async function fetchVesTop5Parallel(): Promise<number | null> {
  try {
    const res = await fetch(BINANCE_P2P_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'User-Agent': 'Mozilla/5.0 (compatible; WCAMBIOS/2.0)',
      },
      body: JSON.stringify({
        asset: 'USDT',
        fiat: 'VES',
        merchantCheck: false,
        page: 1,
        payTypes: VES_TOP5_PAY_TYPES,
        publisherType: null,
        rows: 10,
        tradeType: 'BUY',
      }),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as BinanceSearchResponse;
    const prices = (json.data || [])
      .map((item) => Number(item.adv?.price))
      .filter((p) => Number.isFinite(p) && p > 0)
      .slice(0, 5);
    if (prices.length === 0) return null;
    const avg = prices.reduce((a, b) => a + b, 0) / prices.length;
    return truncDecimals(avg, 2);
  } catch {
    return null;
  }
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

export async function syncBinanceP2P(db: D1Database): Promise<{
  batchId: string;
  reports: P2PSyncCountryReport[];
  updatedCountries: number;
}> {
  const countries = await getAllCountries(db);
  const activeCountries = countries.filter((c) => c.p2p_pages > 0 && c.p2p_pay_types.trim().length > 0);
  const states = await getSystemStates(db);
  const prevTimestamp = states.last_p2p_sync_at || '';
  const newTimestamp = formatSantiagoTimestamp();
  const batchId = crypto.randomUUID();
  const now = Date.now();

  const fetched = await Promise.all(
    activeCountries.map(async (country) => {
      const [buyRaw, sellRaw] = await Promise.all([
        fetchCountrySidePrices(country, 'BUY'),
        fetchCountrySidePrices(country, 'SELL'),
      ]);
      return { country, buyRaw, sellRaw };
    }),
  );

  const statements: D1PreparedStatement[] = [];
  const reports: P2PSyncCountryReport[] = [];
  let updatedCountries = 0;

  for (const { country, buyRaw, sellRaw } of fetched) {
    const buyZ = calculateZScoreFilteredAverage(buyRaw, country.p2p_sigma, country.p2p_decimals);
    const sellZ = calculateZScoreFilteredAverage(sellRaw, country.p2p_sigma, country.p2p_decimals);

    const newBuy = buyZ.average;
    const newSell = sellZ.average;

    if (newBuy !== null || newSell !== null) {
      updatedCountries += 1;
      const finalBuy = newBuy ?? country.p2p_buy_current;
      const finalSell = newSell ?? country.p2p_sell_current;
      const usdtBuy =
        finalBuy !== null ? Number((finalBuy + country.usdt_spread).toFixed(4)) : country.usdt_buy_price;
      const usdtSell =
        finalSell !== null
          ? Number(Math.max(0.0001, finalSell - country.usdt_spread).toFixed(4))
          : country.usdt_sell_price;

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
          .bind(
            country.p2p_buy_current,
            finalBuy,
            country.p2p_sell_current,
            finalSell,
            usdtBuy,
            usdtSell,
            now,
            country.code,
          ),
      );

      const buyPrev = country.p2p_buy_current;
      const sellPrev = country.p2p_sell_current;
      const buyDiff = buyPrev !== null && finalBuy !== null ? buyPrev - finalBuy : null;
      const buyDiffPct = buyDiff !== null && buyPrev ? buyDiff / buyPrev : null;
      const sellDiff = sellPrev !== null && finalSell !== null ? finalSell - sellPrev : null;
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
            finalBuy,
            buyDiff,
            buyDiffPct,
            buyZ.excluded.join(', '),
            sellPrev,
            finalSell,
            sellDiff,
            sellDiffPct,
            sellZ.excluded.join(', '),
            prevTimestamp,
            newTimestamp,
            now,
          ),
      );
    }

    reports.push({
      code: country.code,
      buyAvg: newBuy,
      sellAvg: newSell,
      buySampleCount: buyRaw.length,
      sellSampleCount: sellRaw.length,
      buyOutliers: buyZ.excluded,
      sellOutliers: sellZ.excluded,
    });
  }

  if (statements.length > 0) {
    await db.batch(statements);
    await setSystemState(db, 'last_p2p_sync_at', newTimestamp, now);
    await recalculateRoutesFromD1(db, now);
  }

  return { batchId, reports, updatedCountries };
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
