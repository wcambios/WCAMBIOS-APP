import { describe, expect, it, vi } from 'vitest';
import { BinanceP2PSyncIncompleteError, syncBinanceP2P } from '../services/binance-p2p.service.ts';
import type { CountryRow } from '../types.ts';

function makeCountry(overrides: Partial<CountryRow>): CountryRow {
  return {
    code: 'PA',
    name: 'PANAMA',
    currency_code: 'PAB',
    currency_label: 'Dólares',
    display_order: 8,
    is_origin: 1,
    is_destination: 1,
    calc_regime: 'USD_INVERTED',
    min_send_amount: 50,
    usdt_spread: 0.01,
    p2p_pages: 20,
    p2p_pay_types: 'BanescoPanama,BancoGeneralPanama',
    p2p_decimals: 3,
    p2p_sigma: 1,
    p2p_buy_prev: 1.03,
    p2p_buy_current: 1.035,
    p2p_sell_prev: 1.01,
    p2p_sell_current: 1.012,
    usdt_buy_price: 1.045,
    usdt_sell_price: 1.002,
    general_profit_pct: null,
    updated_at: 0,
    ...overrides,
  };
}

function createMockDb(countries: CountryRow[]) {
  let batchCalls = 0;
  let writeRunCalls = 0;

  const db = {
    prepare(sql: string) {
      let boundArgs: unknown[] = [];
      const stmt = {
        bind(...args: unknown[]) {
          boundArgs = args;
          return stmt;
        },
        async all<T>() {
          if (sql.includes('FROM countries')) {
            return { results: countries as unknown as T[] };
          }
          if (sql.includes('FROM system_state')) {
            return { results: [{ key: 'last_p2p_sync_at', value: '08/12/2026 10:00:00' }] as unknown as T[] };
          }
          if (sql.includes('FROM exchange_routes')) {
            return { results: [] as unknown as T[] };
          }
          return { results: [] as unknown as T[] };
        },
        async first<T>() {
          return null as T | null;
        },
        async run() {
          writeRunCalls += 1;
          return { success: true, meta: { boundArgs } };
        },
      };
      return stmt;
    },
    async batch(statements: unknown[]) {
      batchCalls += 1;
      return statements.map(() => ({ success: true }));
    },
  } as unknown as D1Database;

  return {
    db,
    getBatchCalls: () => batchCalls,
    getWriteRunCalls: () => writeRunCalls,
  };
}

function makeAds(count: number, priceStart: number, step: number, minSingle = 10, maxSingle = 1000, surplus = 500) {
  return Array.from({ length: count }, (_, idx) => ({
    adv: {
      price: (priceStart + idx * step).toFixed(3),
      minSingleTransAmount: String(minSingle),
      maxSingleTransAmount: String(maxSingle),
      surplusAmount: String(surplus),
    },
  }));
}

describe('syncBinanceP2P strict parity and anti-429', () => {
  it('consults PAB for Panama with transAmount, rows=20, status=ONLINE and stops at page 1 when 10 valid ads are collected', async () => {
    const mockDb = createMockDb([makeCountry({ code: 'PA', currency_code: 'PAB', min_send_amount: 50, p2p_pages: 20 })]);
    const calls: Array<{ fiat: string; tradeType: string; page: number; rows: number; transAmount?: string; status?: string }> = [];

    const fetchFn = (async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body || '{}')) as {
        fiat: string;
        tradeType: string;
        page: number;
        rows: number;
        transAmount?: string;
        status?: string;
      };
      calls.push(body);
      const data = body.tradeType === 'BUY' ? makeAds(20, 1.03, 0.001) : makeAds(20, 1.02, -0.001);
      return new Response(JSON.stringify({ code: '000000', data }), { status: 200 });
    }) as typeof fetch;

    const result = await syncBinanceP2P(mockDb.db, {
      interCountryDelayMs: 0,
      retryBaseDelayMs: 0,
      fetchFn,
    });

    expect(calls).toHaveLength(2);
    expect(calls.every((c) => c.fiat === 'PAB' && c.rows === 20 && c.transAmount === '50' && c.status === 'ONLINE')).toBe(true);
    expect(calls.every((c) => c.page === 1)).toBe(true);
    expect(result.updatedCountries).toBe(1);
    expect(result.reports[0].buySampleCount).toBe(10);
    expect(result.reports[0].sellSampleCount).toBe(10);
    expect(mockDb.getBatchCalls()).toBe(1);
  });

  it('paginates beyond page 5 up to p2p_pages when page 1 has fewer than 10 valid ads, and retries HTTP 429 without skipping pages', async () => {
    const mockDb = createMockDb([
      makeCountry({
        code: 'US',
        name: 'EEUU',
        currency_code: 'USD',
        min_send_amount: 50,
        p2p_pages: 10,
        p2p_pay_types: 'Zelle',
      }),
    ]);

    let buy429Once = false;
    const sellPagesRequested: number[] = [];

    const fetchFn = (async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body || '{}')) as { tradeType: string; page: number };
      if (body.tradeType === 'BUY') {
        if (!buy429Once) {
          buy429Once = true;
          return new Response(JSON.stringify({ code: '000003', data: [] }), { status: 429 });
        }
        return new Response(JSON.stringify({ code: '000000', data: makeAds(12, 1.05, 0.001) }), { status: 200 });
      }

      sellPagesRequested.push(body.page);
      // Páginas 1..6 entregan 1 anuncio válido cada una + 1 con límite alto; página 7 completa los 10 válidos
      if (body.page <= 6) {
        return new Response(
          JSON.stringify({
            code: '000000',
            data: [...makeAds(1, 1.01, -0.001), ...makeAds(1, 1.015, 0, 500, 5000, 1000)],
          }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({ code: '000000', data: makeAds(5, 1.005, -0.001) }), { status: 200 });
    }) as typeof fetch;

    const result = await syncBinanceP2P(mockDb.db, {
      interCountryDelayMs: 0,
      retryBaseDelayMs: 0,
      fetchFn,
    });

    expect(buy429Once).toBe(true);
    expect(sellPagesRequested).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(result.reports[0].buySampleCount).toBe(10);
    expect(result.reports[0].sellSampleCount).toBe(10);
  });

  it('aborts atomically with zero D1 writes when any country side has fewer than 10 valid ads', async () => {
    const mockDb = createMockDb([
      makeCountry({ code: 'CL', name: 'CHILE', currency_code: 'CLP', min_send_amount: 250000, p2p_pages: 2 }),
      makeCountry({ code: 'US', name: 'EEUU', currency_code: 'USD', min_send_amount: 50, p2p_pages: 2, p2p_pay_types: 'Zelle' }),
    ]);

    const fetchFn = (async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body || '{}')) as { fiat: string; tradeType: string };
      if (body.fiat === 'USD' && body.tradeType === 'SELL') {
        // Solo 4 anuncios válidos por página x 2 páginas = 8 (< 10)
        return new Response(JSON.stringify({ code: '000000', data: makeAds(4, 1.01, -0.001) }), { status: 200 });
      }
      if (body.fiat === 'CLP') {
        return new Response(JSON.stringify({ code: '000000', data: makeAds(12, 1000, 1, 10000, 5000000, 5000) }), { status: 200 });
      }
      return new Response(JSON.stringify({ code: '000000', data: makeAds(12, 1.05, 0.001) }), { status: 200 });
    }) as typeof fetch;

    let captured: unknown = null;
    try {
      await syncBinanceP2P(mockDb.db, {
        interCountryDelayMs: 0,
        retryBaseDelayMs: 0,
        fetchFn,
      });
    } catch (err) {
      captured = err;
    }

    expect(captured).toBeInstanceOf(BinanceP2PSyncIncompleteError);
    const incomplete = captured as BinanceP2PSyncIncompleteError;
    expect(incomplete.failures).toHaveLength(1);
    expect(incomplete.failures[0]).toMatchObject({ code: 'US', side: 'SELL', found: 8, required: 10 });
    expect(mockDb.getBatchCalls()).toBe(0);
    expect(mockDb.getWriteRunCalls()).toBe(0);
  });

  it('invokes fetch without binding opts as `this` (strict WebIDL workerd compatibility)', async () => {
    const strictWebIdlFetch = async function (this: unknown, _url: RequestInfo | URL, init?: RequestInit) {
      if (this !== undefined && this !== globalThis) {
        throw new TypeError("Illegal invocation: function called with incorrect 'this' reference");
      }
      const body = JSON.parse(String(init?.body || '{}')) as { tradeType: string };
      const data = body.tradeType === 'BUY' ? makeAds(12, 1.03, 0.001) : makeAds(12, 1.02, -0.001);
      return new Response(JSON.stringify({ code: '000000', data }), { status: 200 });
    } as typeof fetch;

    // 1) Ruta por defecto leyendo globalThis.fetch
    const mockDbDefault = createMockDb([makeCountry({ code: 'PA', currency_code: 'PAB', min_send_amount: 50, p2p_pages: 5 })]);
    vi.stubGlobal('fetch', strictWebIdlFetch);
    try {
      const resultDefault = await syncBinanceP2P(mockDbDefault.db, {
        interCountryDelayMs: 0,
        retryBaseDelayMs: 0,
      });
      expect(resultDefault.updatedCountries).toBe(1);
    } finally {
      vi.unstubAllGlobals();
    }

    // 2) Ruta pasando fetchFn explícitamente (antes fallaba al llamar opts.fetchFn)
    const mockDbExplicit = createMockDb([makeCountry({ code: 'PA', currency_code: 'PAB', min_send_amount: 50, p2p_pages: 5 })]);
    const resultExplicit = await syncBinanceP2P(mockDbExplicit.db, {
      interCountryDelayMs: 0,
      retryBaseDelayMs: 0,
      fetchFn: strictWebIdlFetch,
    });
    expect(resultExplicit.updatedCountries).toBe(1);
  });

  it('fails fast without consuming retries on non-transient HTTP 403 responses', async () => {
    const mockDb = createMockDb([makeCountry({ code: 'PA', currency_code: 'PAB', min_send_amount: 50, p2p_pages: 5 })]);
    let callCount = 0;

    const fetchFn = (async () => {
      callCount += 1;
      return new Response('Forbidden', { status: 403 });
    }) as typeof fetch;

    let captured: unknown = null;
    try {
      await syncBinanceP2P(mockDb.db, {
        interCountryDelayMs: 0,
        retryBaseDelayMs: 5000,
        fetchFn,
      });
    } catch (err) {
      captured = err;
    }

    expect(callCount).toBe(2); // exactamente 1 intento BUY + 1 intento SELL, 0 reintentos
    expect(captured).toBeInstanceOf(BinanceP2PSyncIncompleteError);
    const incomplete = captured as BinanceP2PSyncIncompleteError;
    expect(incomplete.failures).toHaveLength(2);
    expect(incomplete.failures[0].reason).toBe('HTTP 403');
  });
});
