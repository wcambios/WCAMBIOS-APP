import { describe, expect, it, vi } from 'vitest';
import {
  BinanceP2PSyncIncompleteError,
  fetchVesTop5Parallel,
  fetchVesTop5ParallelDetailed,
  syncBinanceP2P,
} from '../services/binance-p2p.service.ts';
import { refreshReferenceDollars } from '../services/dollar-feeds.service.ts';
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

  it('routes syncBinanceP2P and fetchVesTop5Parallel through Supabase relay with x-relay-secret and x-region', async () => {
    const relayUrl = 'https://demo.supabase.co/functions/v1/binance-relay';
    const seen: Array<{ url: string; headers: Record<string, string>; payload: Record<string, unknown> }> = [];

    const fetchFn = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const headers = (init?.headers || {}) as Record<string, string>;
      const parsed = JSON.parse(String(init?.body || '{}')) as { payload?: Record<string, unknown> };
      const payload = parsed.payload || {};
      seen.push({ url: String(input), headers, payload });
      const data =
        payload.fiat === 'VES'
          ? makeAds(5, 1080, 1)
          : payload.tradeType === 'BUY'
            ? makeAds(12, 1.03, 0.001)
            : makeAds(12, 1.02, -0.001);
      return new Response(JSON.stringify({ code: '000000', data }), { status: 200 });
    }) as typeof fetch;

    const mockDb = createMockDb([makeCountry({ code: 'PA', currency_code: 'PAB', min_send_amount: 50, p2p_pages: 5 })]);
    const syncRes = await syncBinanceP2P(mockDb.db, {
      interCountryDelayMs: 0,
      retryBaseDelayMs: 0,
      fetchFn,
      relayUrl,
      relaySecret: 'test-relay-secret',
      relayRegion: 'sa-east-1',
    });

    const vesAvg = await fetchVesTop5Parallel({
      fetchFn,
      relayUrl,
      relaySecret: 'test-relay-secret',
    });

    expect(syncRes.updatedCountries).toBe(1);
    expect(vesAvg).toBe(1082);
    expect(seen).toHaveLength(3);
    expect(
      seen.every(
        (call) =>
          call.url === relayUrl &&
          call.headers['x-relay-secret'] === 'test-relay-secret' &&
          call.headers['x-region'] === 'sa-east-1',
      ),
    ).toBe(true);
  });

  it('supports Google Apps Script relay envelope for 200 and 403 upstream responses', async () => {
    const appsScriptUrl = 'https://script.google.com/macros/s/AKfycbTest/exec';
    const sentBodies: Array<{ secret?: string; payload?: Record<string, unknown> }> = [];

    const fetchOk = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body || '{}')) as { secret?: string; payload?: Record<string, unknown> };
      sentBodies.push(body);
      const data = body.payload?.tradeType === 'BUY' ? makeAds(12, 1.03, 0.001) : makeAds(12, 1.02, -0.001);
      return new Response(
        JSON.stringify({ status: 200, body: JSON.stringify({ code: '000000', data }) }),
        { status: 200 },
      );
    }) as typeof fetch;

    const mockDbOk = createMockDb([makeCountry({ code: 'PA', currency_code: 'PAB', min_send_amount: 50, p2p_pages: 5 })]);
    const okRes = await syncBinanceP2P(mockDbOk.db, {
      interCountryDelayMs: 0,
      retryBaseDelayMs: 0,
      fetchFn: fetchOk,
      relayUrl: appsScriptUrl,
      relaySecret: 'apps-secret',
    });

    expect(okRes.updatedCountries).toBe(1);
    expect(sentBodies.every((b) => b.secret === 'apps-secret' && b.payload?.fiat === 'PAB')).toBe(true);

    const fetch403 = (async () => {
      return new Response(JSON.stringify({ status: 403, body: 'Forbidden' }), { status: 200 });
    }) as typeof fetch;

    const mockDb403 = createMockDb([makeCountry({ code: 'PA', currency_code: 'PAB', min_send_amount: 50, p2p_pages: 5 })]);
    await expect(
      syncBinanceP2P(mockDb403.db, {
        interCountryDelayMs: 0,
        retryBaseDelayMs: 0,
        fetchFn: fetch403,
        relayUrl: appsScriptUrl,
        relaySecret: 'apps-secret',
      }),
    ).rejects.toThrow(/HTTP 403/);
  });

  it('calls direct Binance P2P URL when relayUrl is omitted', async () => {
    const urls: string[] = [];
    const fetchFn = (async (input: RequestInfo | URL) => {
      urls.push(String(input));
      return new Response(JSON.stringify({ code: '000000', data: makeAds(5, 1090, 0) }), { status: 200 });
    }) as typeof fetch;

    const avg = await fetchVesTop5Parallel({ fetchFn });
    expect(avg).toBe(1090);
    expect(urls).toEqual(['https://p2p.binance.com/bapi/c2c/v2/friendly/c2c/adv/search']);
  });

  it('reports Paralelo (Binance) when VES Top-5 succeeds and Paralelo (Monitor) with HTTP warning when Binance fails', async () => {
    const detailedFail = await fetchVesTop5ParallelDetailed({
      fetchFn: (async () => new Response('Forbidden', { status: 403 })) as typeof fetch,
    });
    expect(detailedFail).toEqual({
      rate: null,
      source: 'none',
      status: 403,
      error: 'HTTP 403',
    });

    const recordedUpdates: Array<{ sql: string; args: unknown[] }> = [];
    const makeDollarDb = () =>
      ({
        prepare(sql: string) {
          let args: unknown[] = [];
          const stmt = {
            bind(...b: unknown[]) {
              args = b;
              recordedUpdates.push({ sql, args: b });
              return stmt;
            },
            async all<T>() {
              if (sql.includes('FROM reference_dollars')) {
                return {
                  results: [
                    {
                      country_code: 'VE',
                      parallel_rate: 1000,
                      official_rate: 900,
                      euro_rate: 980,
                      parallel_source: 'Monitor dólar',
                      official_source: 'BCV',
                      euro_source: 'Euro BCV',
                      manual_override: 0,
                      updated_at: 0,
                    },
                  ] as unknown as T[],
                };
              }
              return { results: [] as unknown as T[] };
            },
            async first<T>() {
              return null as T | null;
            },
            async run() {
              return { success: true, meta: { args } };
            },
          };
          return stmt;
        },
        async batch(stmts: unknown[]) {
          return stmts.map(() => ({ success: true }));
        },
      }) as unknown as D1Database;

    const okOutcome = await refreshReferenceDollars(makeDollarDb(), {
      bcvRelayUrl: 'https://example.supabase.co/functions/v1/bcv-relay',
      relaySecret: 'test-secret',
      fetchFn: (async (input: RequestInfo | URL) => {
        const u = String(input);
        if (u.includes('p2p.binance.com')) {
          return new Response(JSON.stringify({ code: '000000', data: makeAds(5, 1085, 0) }), { status: 200 });
        }
        if (u.includes('/bcv-relay')) {
          return new Response(JSON.stringify({ ok: true, usd: 947.4028, eur: 1011.4472 }), { status: 200 });
        }
        if (u.includes('rates.dolarvzla.com')) {
          return new Response(JSON.stringify({ current: { usd: 947.4, eur: 1011.44 } }), { status: 200 });
        }
        if (u.includes('/dolares/oficial')) return new Response(JSON.stringify({ promedio: 936.35 }), { status: 200 });
        if (u.includes('/euros/oficial')) return new Response(JSON.stringify({ promedio: 1017.33 }), { status: 200 });
        if (u.includes('/dolares/paralelo')) return new Response(JSON.stringify({ promedio: 1070 }), { status: 200 });
        return new Response('{}', { status: 200 });
      }) as typeof fetch,
    });

    expect(okOutcome.warnings).toEqual([]);
    expect(okOutcome.rates.VE.parallel).toBe(1085);
    expect(okOutcome.rates.VE.official).toBe(947.4);
    expect(okOutcome.rates.VE.euro).toBe(1011.44);
    expect(recordedUpdates.some((u) => u.args.includes('Paralelo (Binance)'))).toBe(true);
    expect(recordedUpdates.some((u) => u.args.includes('BCV (Web)'))).toBe(true);
    expect(recordedUpdates.some((u) => u.args.includes('Euro BCV (Web)'))).toBe(true);

    recordedUpdates.length = 0;
    const fallbackOutcome = await refreshReferenceDollars(makeDollarDb(), {
      bcvRelayUrl: 'https://example.supabase.co/functions/v1/bcv-relay',
      relaySecret: 'test-secret',
      fetchFn: (async (input: RequestInfo | URL) => {
        const u = String(input);
        if (u.includes('p2p.binance.com')) {
          return new Response('Forbidden', { status: 403 });
        }
        if (u.includes('/bcv-relay')) {
          return new Response(JSON.stringify({ ok: false, error: 'HTTP 502' }), { status: 502 });
        }
        if (u.includes('rates.dolarvzla.com')) {
          return new Response(JSON.stringify({ current: { date: '2026-12-21', usd: 947.4028, eur: 1011.4472 } }), { status: 200 });
        }
        if (u.includes('/dolares/oficial')) return new Response(JSON.stringify({ promedio: 936.35 }), { status: 200 });
        if (u.includes('/euros/oficial')) return new Response(JSON.stringify({ promedio: 1017.33 }), { status: 200 });
        if (u.includes('/dolares/paralelo')) return new Response(JSON.stringify({ promedio: 1072.5 }), { status: 200 });
        return new Response('{}', { status: 200 });
      }) as typeof fetch,
    });

    expect(fallbackOutcome.rates.VE.parallel).toBe(1072.5);
    expect(fallbackOutcome.rates.VE.official).toBe(947.4);
    expect(fallbackOutcome.rates.VE.euro).toBe(1011.44);
    expect(fallbackOutcome.warnings).toHaveLength(2);
    expect(fallbackOutcome.warnings[0]).toMatchObject({
      countryCode: 'VE',
      status: 403,
      detail: 'HTTP 403',
      fallbackApplied: 'Paralelo (Monitor)',
    });
    expect(fallbackOutcome.warnings[1]).toMatchObject({
      countryCode: 'VE',
      status: 502,
      detail: 'HTTP 502',
      fallbackApplied: 'BCV (DolarVzla) / Euro (DolarVzla)',
    });
    expect(recordedUpdates.some((u) => u.args.includes('Paralelo (Monitor)'))).toBe(true);
    expect(recordedUpdates.some((u) => u.args.includes('BCV (DolarVzla)'))).toBe(true);
    expect(recordedUpdates.some((u) => u.args.includes('Euro (DolarVzla)'))).toBe(true);

    recordedUpdates.length = 0;
    const dolarApiFallback = await refreshReferenceDollars(makeDollarDb(), {
      bcvRelayUrl: 'https://example.supabase.co/functions/v1/bcv-relay',
      fetchFn: (async (input: RequestInfo | URL) => {
        const u = String(input);
        if (u.includes('p2p.binance.com')) {
          return new Response(JSON.stringify({ code: '000000', data: makeAds(5, 1085, 0) }), { status: 200 });
        }
        if (u.includes('/bcv-relay')) return new Response('Gateway error', { status: 502 });
        if (u.includes('rates.dolarvzla.com')) return new Response('Unavailable', { status: 503 });
        if (u.includes('/dolares/oficial')) return new Response(JSON.stringify({ promedio: 940.7704 }), { status: 200 });
        if (u.includes('/euros/oficial')) return new Response(JSON.stringify({ promedio: 1006.7842 }), { status: 200 });
        return new Response('{}', { status: 200 });
      }) as typeof fetch,
    });
    expect(dolarApiFallback.rates.VE.official).toBe(940.77);
    expect(dolarApiFallback.rates.VE.euro).toBe(1006.78);
    expect(recordedUpdates.some((u) => u.args.includes('BCV (DolarApi)'))).toBe(true);
    expect(recordedUpdates.some((u) => u.args.includes('Euro (DolarApi)'))).toBe(true);

    // Sin bcvRelayUrl (modo local), consulta directamente https://www.bcv.org.ve/ y extrae #dolar/#euro
    recordedUpdates.length = 0;
    const sampleBcvHtml = `
      <div id="euro" class="col-sm-12"><div><div><div>EUR</div><div><strong class="strong-tb"> 1.011,44722928</strong></div></div></div></div>
      <div id="dolar" class="col-sm-12"><div><div><div>USD</div><div><strong class="strong-tb">947,40280000</strong></div></div></div></div>
    `;
    const directLocalOutcome = await refreshReferenceDollars(makeDollarDb(), {
      fetchFn: (async (input: RequestInfo | URL) => {
        const u = String(input);
        if (u.includes('p2p.binance.com')) {
          return new Response(JSON.stringify({ code: '000000', data: makeAds(5, 1085, 0) }), { status: 200 });
        }
        if (u.includes('bcv.org.ve')) {
          return new Response(sampleBcvHtml, { status: 200, headers: { 'Content-Type': 'text/html' } });
        }
        return new Response('{}', { status: 200 });
      }) as typeof fetch,
    });
    expect(directLocalOutcome.warnings).toEqual([]);
    expect(directLocalOutcome.rates.VE.official).toBe(947.4);
    expect(directLocalOutcome.rates.VE.euro).toBe(1011.44);
    expect(recordedUpdates.some((u) => u.args.includes('BCV (Web)'))).toBe(true);
    expect(recordedUpdates.some((u) => u.args.includes('Euro BCV (Web)'))).toBe(true);
  });

  it('supports partial sync updating 10/10 countries, isolating manual vs unstable KV detail, and tagging outliers by index', async () => {
    const kvStore = new Map<string, string>();
    const kv = {
      get: async (k: string, t?: string) => {
        const v = kvStore.get(k) ?? null;
        if (v === null) return null;
        return t === 'json' ? JSON.parse(v) : v;
      },
      put: async (k: string, v: string) => {
        kvStore.set(k, v);
      },
      delete: async (k: string) => {
        kvStore.delete(k);
      },
    } as unknown as KVNamespace;

    const mockDb = createMockDb([
      makeCountry({ code: 'CL', name: 'CHILE', currency_code: 'CLP', min_send_amount: 250000, p2p_pages: 2 }),
      makeCountry({ code: 'US', name: 'EEUU', currency_code: 'USD', min_send_amount: 50, p2p_pages: 2, p2p_pay_types: 'Zelle' }),
    ]);

    const fetchFn = (async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body || '{}')) as { fiat: string; tradeType: string };
      if (body.fiat === 'USD' && body.tradeType === 'BUY') {
        // 4 válidos por página x 2 páginas = 8 (< 10)
        return new Response(JSON.stringify({ code: '000000', data: makeAds(4, 1.05, 0.001) }), { status: 200 });
      }
      if (body.fiat === 'CLP') {
        return new Response(
          JSON.stringify({
            code: '000000',
            data: [...makeAds(1, 1090, 0, 10000, 5000000, 5000), ...makeAds(11, 1000, 0.5, 10000, 5000000, 5000)],
          }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({ code: '000000', data: makeAds(12, 1.01, -0.001) }), { status: 200 });
    }) as typeof fetch;

    const manualRes = await syncBinanceP2P(mockDb.db, {
      interCountryDelayMs: 0,
      retryBaseDelayMs: 0,
      fetchFn,
      kv,
      source: 'manual',
      allowPartial: true,
    });

    expect(manualRes.updatedCountries).toBe(1);
    expect(manualRes.partialCountries).toHaveLength(1);
    expect(manualRes.partialCountries[0]).toMatchObject({ code: 'US', buySampleCount: 8, canAccept: true });
    expect(mockDb.getBatchCalls()).toBe(1);
    expect(kvStore.has('BINANCE_LAST_DETAIL:manual')).toBe(true);
    expect(kvStore.has('BINANCE_LAST_DETAIL:unstable')).toBe(false);

    const clDetail = manualRes.detail.countries.find((c) => c.code === 'CL')!;
    expect(clDetail.buyAds[0].isOutlier).toBe(true);
    expect(clDetail.buyAds[0].diffFromPrev).toBeNull();
    expect(clDetail.buyAds[1].diffFromPrev).toBe(90);

    // Una corrida unstable no sobrescribe la clave manual
    await syncBinanceP2P(mockDb.db, {
      interCountryDelayMs: 0,
      retryBaseDelayMs: 0,
      fetchFn,
      kv,
      source: 'unstable',
      allowPartial: true,
    });
    expect(kvStore.has('BINANCE_LAST_DETAIL:manual')).toBe(true);
    expect(kvStore.has('BINANCE_LAST_DETAIL:unstable')).toBe(true);
    expect(JSON.parse(kvStore.get('BINANCE_LAST_DETAIL:manual')!).source).toBe('manual');
    expect(JSON.parse(kvStore.get('BINANCE_LAST_DETAIL:unstable')!).source).toBe('unstable');
  });
});
