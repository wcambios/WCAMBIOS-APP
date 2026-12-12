import { Hono } from 'hono';
import {
  CALCULATOR_DESTINATIONS,
  CALCULATOR_ORIGINS,
  COUNTRIES,
  PublicQuoteRequestSchema,
  calculateExchangeQuote,
  getAvailableOperations,
} from '@wcambios/domain';
import { rateLimitPublic } from '../middlewares/rate-limit.ts';
import { getFlyerBinary } from '../repositories/kv-cache.repo.ts';
import { ensurePublicSnapshot } from '../services/rates-publisher.service.ts';
import type { AppBindings } from '../types.ts';

export const publicRoutes = new Hono<{ Bindings: AppBindings }>();

publicRoutes.use('*', rateLimitPublic(120, 60_000));

publicRoutes.get('/meta', async (c) => {
  const snapshot = await ensurePublicSnapshot(c.env);

  const origins = CALCULATOR_ORIGINS.map((code) => ({
    code,
    name: COUNTRIES[code].name,
    currencyCode: COUNTRIES[code].currencyCode,
    currencyLabel: COUNTRIES[code].currencyLabel,
  }));

  const destinations = CALCULATOR_DESTINATIONS.map((code) => ({
    code,
    name: COUNTRIES[code].name,
    currencyCode: COUNTRIES[code].currencyCode,
    currencyLabel: COUNTRIES[code].currencyLabel,
  }));

  const availableRoutes = Object.values(snapshot.routes).map((r) => ({
    originCode: r.originCode,
    destCode: r.destCode,
    minAmountLabel: r.minAmountLabel,
    operations: getAvailableOperations(r.originCode, r.destCode),
  }));

  const veRouteSample = Object.values(snapshot.routes).find((r) => r.destCode === 'VE');
  const veDollars = snapshot.veDollars ?? (veRouteSample
    ? {
        parallel: veRouteSample.parallelDollar,
        euro: veRouteSample.euroDollar ?? 0,
        official: veRouteSample.officialDollar,
      }
    : undefined);

  return c.json({
    publishedAt: snapshot.publishedAt,
    veDollars,
    origins,
    destinations,
    availableRoutes,
  });
});

publicRoutes.post('/quote', async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = PublicQuoteRequestSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Datos de cotización inválidos', details: parsed.error.flatten() }, 400);
  }

  const { originCode, destCode, mode, amount } = parsed.data;
  if (originCode === destCode) {
    return c.json({ error: 'El país de origen y destino no pueden ser iguales' }, 400);
  }

  const snapshot = await ensurePublicSnapshot(c.env);
  const route = snapshot.routes[`${originCode}_${destCode}`];
  if (!route) {
    return c.json({ error: 'Ruta de envío no disponible actualmente' }, 404);
  }

  const allowedOps = getAvailableOperations(originCode, destCode);
  if (!allowedOps.some((op) => op.mode === mode)) {
    return c.json({ error: 'Tipo de operación no permitido para esta ruta' }, 400);
  }

  const quote = calculateExchangeQuote({
    originCode,
    destCode,
    mode,
    amount,
    rate: route.rate,
    parallelDollar: route.parallelDollar,
    officialDollar: route.officialDollar,
    euroDollar: route.euroDollar ?? 0,
    minAmountLabel: route.minAmountLabel,
    rateUnitLabel: route.rateUnitLabel,
  });

  return c.json({
    publishedAt: snapshot.publishedAt,
    quote,
  });
});

publicRoutes.get('/flyers/:slug/image', async (c) => {
  const slug = c.req.param('slug');
  const buf = await getFlyerBinary(c.env.KV, slug);
  if (!buf) {
    return c.json({ error: 'Publicidad no encontrada' }, 404);
  }
  return new Response(buf, {
    headers: {
      'Content-Type': 'image/png',
      'Cache-Control': 'public, max-age=300',
    },
  });
});
