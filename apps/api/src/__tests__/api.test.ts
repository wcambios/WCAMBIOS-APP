import { describe, expect, it } from 'vitest';
import worker from '../index.ts';
import type { AppBindings, PublicRatesSnapshot } from '../types.ts';

function createMockKV(initial: Record<string, string> = {}) {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    async get(key: string, type?: string) {
      const val = store.get(key) ?? null;
      if (val === null) return null;
      if (type === 'json') return JSON.parse(val);
      return val;
    },
    async put(key: string, value: string | ArrayBuffer) {
      store.set(key, typeof value === 'string' ? value : '[binary]');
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

  return {
    DB: {} as D1Database,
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
});
