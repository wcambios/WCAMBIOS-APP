import { describe, expect, it } from 'vitest';
import worker from '../index.ts';
import { publishRatesToProduction } from '../services/rates-publisher.service.ts';
import type { AppBindings, PublicRatesSnapshot } from '../types.ts';

function createMockKV(initial: Record<string, string> = {}) {
  const store = new Map<string, string | ArrayBuffer>(Object.entries(initial));
  return {
    async get(key: string, type?: string) {
      const val = store.get(key) ?? null;
      if (val === null) return null;
      if (type === 'arrayBuffer') {
        if (val instanceof ArrayBuffer) return val;
        return new TextEncoder().encode(val).buffer;
      }
      const str = typeof val === 'string' ? val : new TextDecoder().decode(val);
      if (type === 'json') return JSON.parse(str);
      return str;
    },
    async put(key: string, value: string | ArrayBuffer) {
      store.set(key, value);
    },
    async delete(key: string) {
      store.delete(key);
    },
  } as unknown as KVNamespace;
}

function createEnv(): AppBindings {
  const snapshot: PublicRatesSnapshot = {
    publishedAt: 1796664299877,
    veDollars: {
      parallel: 1077.79,
      euro: 1017.33,
      official: 936.35,
    },
    routes: {
      CL_VE: {
        originCode: 'CL',
        destCode: 'VE',
        rate: 0.948,
        parallelDollar: 1077.79,
        officialDollar: 936.35,
        euroDollar: 1017.33,
        minAmountLabel: '10.000 CLP',
        rateUnitLabel: 'Bolívares x Peso Chileno',
      },
      CL_US: {
        originCode: 'CL',
        destCode: 'US',
        rate: 1129,
        parallelDollar: 1,
        officialDollar: 1,
        euroDollar: 0,
        minAmountLabel: '30.000 CLP',
        rateUnitLabel: 'Pesos Chilenos x Dólar',
      },
    },
  };

  const systemState = new Map<string, string>();

  const makeStmt = (sql: string, bound: unknown[] = []) => ({
    bind: (...args: unknown[]) => makeStmt(sql, args),
    run: async () => {
      if (sql.includes('INTO system_state') && bound.length >= 2) {
        systemState.set(String(bound[0]), String(bound[1]));
      }
      return { success: true };
    },
    all: async () => {
      if (sql.includes('FROM system_state')) {
        return {
          results: Array.from(systemState.entries()).map(([key, value]) => ({ key, value })),
        };
      }
      if (sql.includes('FROM countries')) {
        return {
          results: [
            {
              code: 'CL',
              name: 'CHILE',
              currency_code: 'CLP',
              currency_label: 'Pesos Chilenos',
              display_order: 1,
              is_origin: 1,
              is_destination: 1,
              calc_regime: 'STANDARD_FIAT',
              min_send_amount: 10000,
              usdt_spread: 0,
              p2p_pages: 10,
              p2p_pay_types: '',
              p2p_decimals: 2,
              p2p_sigma: 1,
              p2p_buy_prev: null,
              p2p_buy_current: 1059,
              p2p_sell_prev: null,
              p2p_sell_current: 1060,
              usdt_buy_price: 1059,
              usdt_sell_price: 1060,
              general_profit_pct: 0.06,
              updated_at: 0,
            },
            {
              code: 'VE',
              name: 'VENEZUELA',
              currency_code: 'VES',
              currency_label: 'Bolívares',
              display_order: 2,
              is_origin: 1,
              is_destination: 1,
              calc_regime: 'VE_DUAL',
              min_send_amount: 10,
              usdt_spread: 0,
              p2p_pages: 10,
              p2p_pay_types: '',
              p2p_decimals: 2,
              p2p_sigma: 1,
              p2p_buy_prev: null,
              p2p_buy_current: 1070,
              p2p_sell_prev: null,
              p2p_sell_current: 1075,
              usdt_buy_price: 1070,
              usdt_sell_price: 1075,
              general_profit_pct: 0.06,
              updated_at: 0,
            },
          ],
        };
      }
      if (sql.includes('FROM exchange_routes')) {
        return {
          results: [
            {
              id: 'CL_VE',
              origin_code: 'CL',
              dest_code: 'VE',
              decimals: 3,
              published_rate: 0.948,
              draft_rate: 0.948,
              is_published: 1,
              min_amount_label: '10.000 CLP',
              rate_unit_label: 'Bolívares x Peso Chileno',
            },
            {
              id: 'CL_US',
              origin_code: 'CL',
              dest_code: 'US',
              decimals: 0,
              published_rate: 1129,
              draft_rate: 1129,
              is_published: 1,
              min_amount_label: '30.000 CLP',
              rate_unit_label: 'Pesos Chilenos x Dólar',
            },
          ],
        };
      }
      if (sql.includes('FROM reference_dollars')) {
        return {
          results: [
            {
              country_code: 'VE',
              parallel_rate: 1077.79,
              official_rate: 936.35,
              euro_rate: 1017.33,
              parallel_source: 'Paralelo (Binance)',
              official_source: 'BCV (Web)',
              euro_source: 'Euro BCV (Web)',
              manual_override: 0,
              updated_at: 0,
            },
          ],
        };
      }
      return { results: [] };
    },
    first: async () => null,
  });

  return {
    DB: {
      prepare: (sql: string) => makeStmt(sql),
      batch: async (stmts: Array<{ run?: () => Promise<unknown> }>) => {
        for (const s of stmts) {
          if (s.run) await s.run();
        }
        return [];
      },
    } as unknown as D1Database,
    KV: createMockKV({ PUBLIC_RATES_SNAPSHOT: JSON.stringify(snapshot) }),
    MASTER_ADMIN_KEY: 'test-master-key',
    PIN_GENERAL: '111111',
    PIN_PERU: '222222',
    JWT_SECRET: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
  };
}

describe('WCAMBIOS API Worker', () => {
  it('responds ok on /health', async () => {
    const res = await worker.fetch(new Request('http://localhost/health'), createEnv(), {} as ExecutionContext);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean };
    expect(body.ok).toBe(true);
  });

  it('authenticates Master Key -> JWT and checks General vs Peru PINs', async () => {
    const env = createEnv();

    const badLogin = await worker.fetch(
      new Request('http://localhost/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ masterKey: 'wrong' }),
      }),
      env,
      {} as ExecutionContext,
    );
    expect(badLogin.status).toBe(401);

    const goodLogin = await worker.fetch(
      new Request('http://localhost/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ masterKey: 'test-master-key' }),
      }),
      env,
      {} as ExecutionContext,
    );
    expect(goodLogin.status).toBe(200);
    const { token } = (await goodLogin.json()) as { token: string };
    expect(token.split('.')).toHaveLength(3);

    const noAuthRes = await worker.fetch(
      new Request('http://localhost/api/admin/calculator-state'),
      env,
      {} as ExecutionContext,
    );
    expect(noAuthRes.status).toBe(401);

    const pinPeruOk = await worker.fetch(
      new Request('http://localhost/api/auth/verify-pin', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ pin: '222222', originCode: 'PE' }),
      }),
      env,
      {} as ExecutionContext,
    );
    expect(pinPeruOk.status).toBe(200);

    const pinPeruRejectsGeneral = await worker.fetch(
      new Request('http://localhost/api/auth/verify-pin', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ pin: '111111', originCode: 'PE' }),
      }),
      env,
      {} as ExecutionContext,
    );
    expect(pinPeruRejectsGeneral.status).toBe(403);
  });

  it('serves /api/public/meta without confidential matrix fields and calculates quotes', async () => {
    const env = createEnv();

    const metaRes = await worker.fetch(new Request('http://localhost/api/public/meta'), env, {} as ExecutionContext);
    expect(metaRes.status).toBe(200);
    const metaText = await metaRes.text();
    expect(metaText).not.toContain('0.948');
    expect(metaText).not.toContain('usdt');
    const metaJson = JSON.parse(metaText) as { veDollars?: { parallel: number; euro: number; official: number } };
    expect(metaJson.veDollars?.euro).toBe(1017.33);

    const quoteRes = await worker.fetch(
      new Request('http://localhost/api/public/quote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          originCode: 'CL',
          destCode: 'VE',
          mode: 'RECEIVE_USD',
          amount: 100,
        }),
      }),
      env,
      {} as ExecutionContext,
    );
    expect(quoteRes.status).toBe(200);
    const quoteBody = (await quoteRes.json()) as {
      quote: { rate: number; euroDollar: number; parallel: { amountToPay: number }; euro?: { amountToPay: number } };
    };
    expect(quoteBody.quote.rate).toBe(0.948);
    expect(quoteBody.quote.euroDollar).toBe(1017.33);
    expect(quoteBody.quote.euro?.amountToPay).toBe(107314);
  });

  it('requires PIN on unstable/deactivate and flyers upload routes', async () => {
    const env = createEnv();
    const loginRes = await worker.fetch(
      new Request('http://localhost/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ masterKey: 'test-master-key' }),
      }),
      env,
      {} as ExecutionContext,
    );
    const { token } = (await loginRes.json()) as { token: string };

    const deactNoPin = await worker.fetch(
      new Request('http://localhost/api/admin/binance/unstable/deactivate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({}),
      }),
      env,
      {} as ExecutionContext,
    );
    expect(deactNoPin.status).toBe(403);

    const flyerNoPin = await worker.fetch(
      new Request('http://localhost/api/admin/flyers/chile', {
        method: 'PUT',
        headers: { 'Content-Type': 'image/png', Authorization: `Bearer ${token}` },
        body: new Uint8Array(2048),
      }),
      env,
      {} as ExecutionContext,
    );
    expect(flyerNoPin.status).toBe(403);

    const clearAccountsNoPin = await worker.fetch(
      new Request('http://localhost/api/admin/accounts', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({}),
      }),
      env,
      {} as ExecutionContext,
    );
    expect(clearAccountsNoPin.status).toBe(403);

    const clearAccountsBadPin = await worker.fetch(
      new Request('http://localhost/api/admin/accounts', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ pin: '999999' }),
      }),
      env,
      {} as ExecutionContext,
    );
    expect(clearAccountsBadPin.status).toBe(403);
  });

  it('manages v2 multi-layer Splash renders and prunes orphan assets on reset', async () => {
    const env = createEnv();
    const loginRes = await worker.fetch(
      new Request('http://localhost/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ masterKey: 'test-master-key' }),
      }),
      env,
      {} as ExecutionContext,
    );
    const { token } = (await loginRes.json()) as { token: string };

    const uploadRender = await worker.fetch(
      new Request('http://localhost/api/admin/settings/brand/splash-asset/mobile-render', {
        method: 'PUT',
        headers: {
          'Content-Type': 'image/webp',
          Authorization: `Bearer ${token}`,
          'X-WCAMBIOS-PIN': '111111',
        },
        body: new Uint8Array(512),
      }),
      env,
      {} as ExecutionContext,
    );
    expect(uploadRender.status).toBe(200);

    const saveConfig = await worker.fetch(
      new Request('http://localhost/api/admin/settings/brand/splash-config', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'X-WCAMBIOS-PIN': '111111',
        },
        body: JSON.stringify({
          mobileRenderUpdatedAt: 1700000001,
          desktopRenderUpdatedAt: 0,
          mobile: { bgColor: '#040D3A', grid: { vertical: 4, horizontal: 6 }, layers: [] },
          desktop: { bgColor: '#040D3A', grid: { vertical: 3, horizontal: 3 }, layers: [] },
        }),
      }),
      env,
      {} as ExecutionContext,
    );
    expect(saveConfig.status).toBe(200);

    const getPublicRender = await worker.fetch(
      new Request('http://localhost/api/public/brand/splash/mobile-render?v=1700000001'),
      env,
      {} as ExecutionContext,
    );
    expect(getPublicRender.status).toBe(200);
    expect(getPublicRender.headers.get('Content-Type')).toBe('image/webp');
    expect(getPublicRender.headers.get('Cache-Control')).toContain('immutable');
  });

  it('manages Ad Manager campaigns, visibility, ordering, dynamic public feed & PIN protection', async () => {
    const env = createEnv();
    const loginRes = await worker.fetch(
      new Request('http://localhost/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ masterKey: 'test-master-key' }),
      }),
      env,
      {} as ExecutionContext,
    );
    const { token } = (await loginRes.json()) as { token: string };

    const uploadAsset = await worker.fetch(
      new Request('http://localhost/api/admin/ads/asset/ad-img-1', {
        method: 'PUT',
        headers: {
          'Content-Type': 'image/png',
          Authorization: `Bearer ${token}`,
          'X-WCAMBIOS-PIN': '111111',
        },
        body: new Uint8Array(512),
      }),
      env,
      {} as ExecutionContext,
    );
    expect(uploadAsset.status).toBe(200);

    const saveAdRes = await worker.fetch(
      new Request('http://localhost/api/admin/ads/camp_1', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'X-WCAMBIOS-PIN': '111111',
        },
        body: JSON.stringify({
          title: 'Tasa Chile VE',
          format: '1:1',
          bgColor: '#06154F',
          grid: { vertical: 3, horizontal: 3 },
          showAdmin: true,
          showClient: true,
          sortOrder: 0,
          layers: [
            {
              id: 'lyr_1',
              type: 'image',
              name: 'Fondo',
              assetKey: 'ad-img-1',
              updatedAt: 1700000000,
              naturalWidth: 1080,
              naturalHeight: 1080,
            },
            {
              id: 'lyr_2',
              type: 'text',
              name: 'Tasa',
              text: 'CL→VE {{RATE:CL_VE}}',
              fontFamily: 'Montserrat',
              fontWeight: 800,
            },
          ],
        }),
      }),
      env,
      {} as ExecutionContext,
    );
    expect(saveAdRes.status).toBe(200);

    const publicAdsRes = await worker.fetch(
      new Request('http://localhost/api/public/ads'),
      env,
      {} as ExecutionContext,
    );
    expect(publicAdsRes.status).toBe(200);
    const publicAdsBody = (await publicAdsRes.json()) as {
      campaigns: Array<{ id: string }>;
      dynamicContext: { routes: Array<{ originCode: string; destCode: string; rate: number }> };
    };
    expect(publicAdsBody.campaigns).toHaveLength(7);
    expect(publicAdsBody.campaigns[0].id).toBe('camp_1');
    expect(publicAdsBody.campaigns.some((c) => c.id === 'native-chile')).toBe(true);
    expect(publicAdsBody.dynamicContext.routes.some((r) => r.originCode === 'CL' && r.destCode === 'VE')).toBe(true);
    // Seguridad: el endpoint público nunca expone precios USDT ni márgenes
    expect(JSON.stringify(publicAdsBody)).not.toContain('usdt_buy_price');
    expect(JSON.stringify(publicAdsBody)).not.toContain('individual_profit_pct');

    // Render PNG pregenerado por campaña
    const uploadRenderRes = await worker.fetch(
      new Request('http://localhost/api/admin/ads/camp_1/render', {
        method: 'PUT',
        headers: {
          'Content-Type': 'image/png',
          Authorization: `Bearer ${token}`,
          'X-WCAMBIOS-PIN': '111111',
        },
        body: new Uint8Array(512),
      }),
      env,
      {} as ExecutionContext,
    );
    expect(uploadRenderRes.status).toBe(200);

    const getRenderRes = await worker.fetch(
      new Request('http://localhost/api/public/ads/render/camp_1?v=1700000000'),
      env,
      {} as ExecutionContext,
    );
    expect(getRenderRes.status).toBe(200);
    expect(getRenderRes.headers.get('Content-Type')).toBe('image/png');

    const dailyRes = await worker.fetch(new Request('http://localhost/api/public/daily-rates'), env, {} as ExecutionContext);
    expect(dailyRes.status).toBe(200);
    const dailyBody = (await dailyRes.json()) as { routes: Array<{ originCode: string; rate: number }> };
    expect(dailyBody.routes.length).toBeGreaterThanOrEqual(2);
    expect(JSON.stringify(dailyBody)).not.toContain('usdt');

    // Toggle visibilidad rápido sin PIN
    const toggleVis = await worker.fetch(
      new Request('http://localhost/api/admin/ads/camp_1/visibility', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ showClient: false }),
      }),
      env,
      {} as ExecutionContext,
    );
    expect(toggleVis.status).toBe(200);

    const afterHideRes = await worker.fetch(new Request('http://localhost/api/public/ads'), env, {} as ExecutionContext);
    const afterHide = (await afterHideRes.json()) as { campaigns: Array<{ id: string }> };
    expect(afterHide.campaigns.some((c) => c.id === 'camp_1')).toBe(false);
    expect(afterHide.campaigns).toHaveLength(6);

    // Duplicar publicidad (sin PIN): clona justo después de la original manteniendo binarios aislados
    const dupRes = await worker.fetch(
      new Request('http://localhost/api/admin/ads/camp_1/duplicate', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }),
      env,
      {} as ExecutionContext,
    );
    expect(dupRes.status).toBe(200);
    const dupBody = (await dupRes.json()) as {
      ok: boolean;
      duplicatedId: string;
      campaigns: Array<{
        id: string;
        title: string;
        layers: Array<{ type: string; assetKey?: string }>;
      }>;
    };
    expect(dupBody.ok).toBe(true);
    const origIdx = dupBody.campaigns.findIndex((c) => c.id === 'camp_1');
    expect(origIdx).toBeGreaterThanOrEqual(0);
    expect(dupBody.campaigns[origIdx + 1].id).toBe(dupBody.duplicatedId);
    expect(dupBody.campaigns[origIdx + 1].title).toBe('Tasa Chile VE (Copia)');
    expect(dupBody.campaigns[origIdx + 1].layers[0].assetKey).not.toBe('ad-img-1');

    // Eliminar requiere PIN válido
    const delNoPin = await worker.fetch(
      new Request('http://localhost/api/admin/ads/camp_1', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      }),
      env,
      {} as ExecutionContext,
    );
    expect(delNoPin.status).toBe(403);

    const delOk = await worker.fetch(
      new Request('http://localhost/api/admin/ads/camp_1', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}`, 'X-WCAMBIOS-PIN': '111111' },
      }),
      env,
      {} as ExecutionContext,
    );
    expect(delOk.status).toBe(200);

    // La copia conserva su propio binario render y activo aislado tras eliminar la original
    const dupRenderAfterDelete = await worker.fetch(
      new Request(`http://localhost/api/public/ads/render/${encodeURIComponent(dupBody.duplicatedId)}`),
      env,
      {} as ExecutionContext,
    );
    expect(dupRenderAfterDelete.status).toBe(200);

    // Editar dólares de referencia actualiza adsContextUpdatedAt sin marcar lastFlyersAt; subir render sí actualiza lastFlyersAt
    const updateDollarRes = await worker.fetch(
      new Request('http://localhost/api/admin/settings/dollars', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          countryCode: 'VE',
          parallelRate: 1110,
          officialRate: 947.4,
          euroRate: 1011.44,
          manualOverride: true,
        }),
      }),
      env,
      {} as ExecutionContext,
    );
    expect(updateDollarRes.status).toBe(200);

    const calcAfterDollarRes = await worker.fetch(
      new Request('http://localhost/api/admin/calculator-state', {
        headers: { Authorization: `Bearer ${token}` },
      }),
      env,
      {} as ExecutionContext,
    );
    const calcAfterDollar = (await calcAfterDollarRes.json()) as {
      lastPublishedAt: number;
      lastFullPublishedAt: number;
      lastFlyersAt: number;
      adsContextUpdatedAt: number;
    };
    expect(calcAfterDollar.adsContextUpdatedAt).toBeGreaterThan(0);

    // Publicar país individual actualiza lastPublishedAt pero conserva lastFullPublishedAt anterior
    await env.DB.prepare('INSERT OR REPLACE INTO system_state (key, value, updated_at) VALUES (?, ?, ?)')
      .bind('last_published_at', '1700000000000', 1700000000000)
      .run();
    await publishRatesToProduction(env, { originCode: 'CL', refreshFeeds: false });
    const calcAfterSingleRes = await worker.fetch(
      new Request('http://localhost/api/admin/calculator-state', {
        headers: { Authorization: `Bearer ${token}` },
      }),
      env,
      {} as ExecutionContext,
    );
    const calcAfterSingle = (await calcAfterSingleRes.json()) as {
      lastPublishedAt: number;
      lastFullPublishedAt: number;
    };
    expect(calcAfterSingle.lastPublishedAt).toBeGreaterThan(1700000000000);
    expect(calcAfterSingle.lastFullPublishedAt).toBe(1700000000000);

    // Publicar matriz completa actualiza ambos
    await publishRatesToProduction(env, { refreshFeeds: false });
    const calcAfterFullRes = await worker.fetch(
      new Request('http://localhost/api/admin/calculator-state', {
        headers: { Authorization: `Bearer ${token}` },
      }),
      env,
      {} as ExecutionContext,
    );
    const calcAfterFull = (await calcAfterFullRes.json()) as {
      lastPublishedAt: number;
      lastFullPublishedAt: number;
    };
    expect(calcAfterFull.lastFullPublishedAt).toBe(calcAfterFull.lastPublishedAt);
    expect(calcAfterFull.lastFullPublishedAt).toBeGreaterThan(1700000000000);

    const renderUploadAfterDollar = await worker.fetch(
      new Request(`http://localhost/api/admin/ads/${encodeURIComponent(dupBody.duplicatedId)}/render`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'image/png',
          Authorization: `Bearer ${token}`,
          'X-WCAMBIOS-PIN': '111111',
        },
        body: new Uint8Array(512),
      }),
      env,
      {} as ExecutionContext,
    );
    expect(renderUploadAfterDollar.status).toBe(200);
    const renderBody = (await renderUploadAfterDollar.json()) as { ok: boolean; lastFlyersAt?: number };
    expect(renderBody.lastFlyersAt).toBeGreaterThan(0);

    const publicAdsAfterRender = await worker.fetch(
      new Request('http://localhost/api/public/ads'),
      env,
      {} as ExecutionContext,
    );
    const publicAdsJson = (await publicAdsAfterRender.json()) as {
      dynamicContext: { adsUpdatedAt?: number };
    };
    expect(publicAdsJson.dynamicContext.adsUpdatedAt).toBeGreaterThanOrEqual(renderBody.lastFlyersAt || 0);

    // Subida binaria paralela (?skipFinalize=1) + finalización atómica en lote
    const binOnlyRes = await worker.fetch(
      new Request(`http://localhost/api/admin/ads/${encodeURIComponent(dupBody.duplicatedId)}/render?skipFinalize=1`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'image/png',
          Authorization: `Bearer ${token}`,
          'X-WCAMBIOS-PIN': '111111',
        },
        body: new Uint8Array(1024),
      }),
      env,
      {} as ExecutionContext,
    );
    expect(binOnlyRes.status).toBe(200);
    const binOnlyJson = (await binOnlyRes.json()) as {
      ok: boolean;
      id: string;
      renderUpdatedAt: number;
      renderSizeBytes: number;
    };
    expect(binOnlyJson.ok).toBe(true);
    expect(binOnlyJson.id).toBe(dupBody.duplicatedId);
    expect(binOnlyJson.renderSizeBytes).toBe(1024);

    // Finalize exige PIN general válido
    const finNoPin = await worker.fetch(
      new Request('http://localhost/api/admin/ads/renders/finalize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ items: [{ id: binOnlyJson.id, renderUpdatedAt: binOnlyJson.renderUpdatedAt, renderSizeBytes: binOnlyJson.renderSizeBytes }] }),
      }),
      env,
      {} as ExecutionContext,
    );
    expect(finNoPin.status).toBe(403);

    const finOk = await worker.fetch(
      new Request('http://localhost/api/admin/ads/renders/finalize', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'X-WCAMBIOS-PIN': '111111',
        },
        body: JSON.stringify({
          items: [
            {
              id: binOnlyJson.id,
              renderUpdatedAt: binOnlyJson.renderUpdatedAt,
              renderSizeBytes: binOnlyJson.renderSizeBytes,
            },
          ],
        }),
      }),
      env,
      {} as ExecutionContext,
    );
    expect(finOk.status).toBe(200);
    const finJson = (await finOk.json()) as {
      ok: boolean;
      lastFlyersAt: number;
      campaigns: Array<{ id: string; renderUpdatedAt?: number; renderSizeBytes?: number }>;
    };
    expect(finJson.ok).toBe(true);
    expect(finJson.lastFlyersAt).toBeGreaterThanOrEqual(renderBody.lastFlyersAt || 0);
    const updatedCamp = finJson.campaigns.find((c) => c.id === dupBody.duplicatedId);
    expect(updatedCamp?.renderUpdatedAt).toBe(finJson.lastFlyersAt);
    expect(updatedCamp?.renderSizeBytes).toBe(1024);
  });

  it('persists route calc_mode via PATCH /api/admin/updater/routes/:id/calc-mode without PIN', async () => {
    const env = createEnv();
    const loginRes = await worker.fetch(
      new Request('http://localhost/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ masterKey: 'test-master-key' }),
      }),
      env,
      {} as ExecutionContext,
    );
    const { token } = (await loginRes.json()) as { token: string };

    const badRes = await worker.fetch(
      new Request('http://localhost/api/admin/updater/routes/CL_VE/calc-mode', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ calcMode: 'INVALID' }),
      }),
      env,
      {} as ExecutionContext,
    );
    expect(badRes.status).toBe(400);

    const noAuth = await worker.fetch(
      new Request('http://localhost/api/admin/updater/routes/CL_VE/calc-mode', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ calcMode: 'DIVIDE' }),
      }),
      env,
      {} as ExecutionContext,
    );
    expect(noAuth.status).toBe(401);

    const okRes = await worker.fetch(
      new Request('http://localhost/api/admin/updater/routes/CL_VE/calc-mode', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ calcMode: 'DIVIDE' }),
      }),
      env,
      {} as ExecutionContext,
    );
    expect(okRes.status).toBe(200);
    const okJson = (await okRes.json()) as { ok: boolean; route: { id: string } | null };
    expect(okJson.ok).toBe(true);
    expect(okJson.route?.id).toBe('CL_VE');
  });

  it('serves separated Binance detail KV endpoints and acknowledges unstable cron alert', async () => {
    const env = createEnv();
    const loginRes = await worker.fetch(
      new Request('http://localhost/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ masterKey: 'test-master-key' }),
      }),
      env,
      {} as ExecutionContext,
    );
    const { token } = (await loginRes.json()) as { token: string };

    const detailManual = await worker.fetch(
      new Request('http://localhost/api/admin/binance/detail?source=manual', {
        headers: { Authorization: `Bearer ${token}` },
      }),
      env,
      {} as ExecutionContext,
    );
    expect(detailManual.status).toBe(200);
    expect(((await detailManual.json()) as { source: string; detail: unknown }).source).toBe('manual');

    const detailUnstable = await worker.fetch(
      new Request('http://localhost/api/admin/binance/detail?source=unstable', {
        headers: { Authorization: `Bearer ${token}` },
      }),
      env,
      {} as ExecutionContext,
    );
    expect(detailUnstable.status).toBe(200);
    expect(((await detailUnstable.json()) as { source: string; detail: unknown }).source).toBe('unstable');

    const historyTableRes = await worker.fetch(
      new Request('http://localhost/api/admin/binance/history?mode=table&startDate=01/12/2026&endDate=25/12/2026', {
        headers: { Authorization: `Bearer ${token}` },
      }),
      env,
      {} as ExecutionContext,
    );
    expect(historyTableRes.status).toBe(200);

    const ackRes = await worker.fetch(
      new Request('http://localhost/api/admin/binance/unstable/alert-ack', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ alertId: 'batch-123' }),
      }),
      env,
      {} as ExecutionContext,
    );
    expect(ackRes.status).toBe(200);
  });
});
