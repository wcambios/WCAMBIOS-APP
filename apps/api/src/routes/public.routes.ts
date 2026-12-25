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
import {
  getAdAssetBinary,
  getAdCampaignRender,
  getAdCatalog,
  isValidAdAssetKey,
  isValidAdId,
} from '../repositories/ads-kv.repo.ts';
import {
  getBrandLogoBinary,
  getBrandLogoMeta,
  getBrandSplashConfig,
  getFlyerBinary,
  getSplashAssetBinary,
  isValidSplashAssetSlot,
} from '../repositories/kv-cache.repo.ts';
import { ensurePublicSnapshot } from '../services/rates-publisher.service.ts';
import type { AppBindings } from '../types.ts';

export const publicRoutes = new Hono<{ Bindings: AppBindings }>();

publicRoutes.use('*', rateLimitPublic(120, 60_000));

publicRoutes.get('/meta', async (c) => {
  const [snapshot, brandMeta, brandSplash, adCatalog] = await Promise.all([
    ensurePublicSnapshot(c.env),
    getBrandLogoMeta(c.env.KV),
    getBrandSplashConfig(c.env.KV),
    getAdCatalog(c.env.KV),
  ]);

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

  const publicCampaigns = adCatalog.campaigns.filter((item) => item.showClient);

  return c.json({
    publishedAt: snapshot.publishedAt,
    brandLogoUpdatedAt: brandMeta?.logoUpdatedAt || 0,
    brandSplash,
    veDollars,
    publicAdsCount: publicCampaigns.length,
    origins,
    destinations,
    availableRoutes,
  });
});

publicRoutes.get('/daily-rates', async (c) => {
  const snapshot = await ensurePublicSnapshot(c.env);
  const publicRoutesList = Object.values(snapshot.routes).map((r) => ({
    originCode: r.originCode,
    destCode: r.destCode,
    rate: r.rate,
    decimals: r.decimals ?? 2,
    minAmountLabel: r.minAmountLabel,
    rateUnitLabel: r.rateUnitLabel,
  }));
  return c.json({
    publishedAt: snapshot.publishedAt,
    referenceDollars: snapshot.referenceDollars || [],
    routes: publicRoutesList,
  });
});

publicRoutes.get('/ads', async (c) => {
  const [snapshot, adCatalog] = await Promise.all([
    ensurePublicSnapshot(c.env),
    getAdCatalog(c.env.KV),
  ]);

  const publicCampaigns = adCatalog.campaigns.filter((item) => item.showClient);
  const publicRoutesList = Object.values(snapshot.routes).map((r) => ({
    originCode: r.originCode,
    destCode: r.destCode,
    rate: r.rate,
    decimals: r.decimals ?? 2,
    minAmountLabel: r.minAmountLabel,
    rateUnitLabel: r.rateUnitLabel,
  }));

  return c.json({
    publishedAt: snapshot.publishedAt,
    campaigns: publicCampaigns,
    dynamicContext: {
      publishedAt: snapshot.publishedAt,
      adsUpdatedAt: snapshot.adsUpdatedAt ?? snapshot.publishedAt,
      routes: publicRoutesList,
      referenceDollars: snapshot.referenceDollars || [],
      flyerNotes: snapshot.flyerNotes || {},
      mobileRecharges: snapshot.mobileRecharges || [],
    },
  });
});

publicRoutes.get('/ads/render/:id', async (c) => {
  const id = c.req.param('id');
  if (!isValidAdId(id)) {
    return c.json({ error: 'Identificador inválido' }, 400);
  }
  const buf = await getAdCampaignRender(c.env.KV, id);
  if (!buf) {
    return c.json({ error: 'Render PNG no generado aún' }, 404);
  }
  const hasVersion = Boolean(c.req.query('v'));
  return new Response(buf, {
    headers: {
      'Content-Type': 'image/png',
      'Cache-Control': hasVersion ? 'public, max-age=31536000, immutable' : 'public, max-age=300',
    },
  });
});

publicRoutes.get('/ads/asset/:assetKey', async (c) => {
  const assetKey = c.req.param('assetKey');
  if (!isValidAdAssetKey(assetKey)) {
    return c.json({ error: 'Recurso de publicidad inválido' }, 400);
  }
  const asset = await getAdAssetBinary(c.env.KV, assetKey);
  if (!asset) {
    return c.json({ error: 'Imagen no encontrada' }, 404);
  }
  const hasVersion = Boolean(c.req.query('v'));
  return new Response(asset.buffer, {
    headers: {
      'Content-Type': asset.contentType,
      'Cache-Control': hasVersion ? 'public, max-age=31536000, immutable' : 'public, max-age=300',
    },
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
    calcMode: route.calcMode,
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

publicRoutes.get('/brand/logo', async (c) => {
  const asset = await getBrandLogoBinary(c.env.KV);
  if (!asset) {
    return c.json({ error: 'Logo personalizado no configurado' }, 404);
  }
  const hasVersion = Boolean(c.req.query('v'));
  return new Response(asset.buffer, {
    headers: {
      'Content-Type': asset.contentType,
      'Cache-Control': hasVersion ? 'public, max-age=31536000, immutable' : 'public, max-age=300',
    },
  });
});

publicRoutes.get('/brand/splash/:slot', async (c) => {
  const slot = c.req.param('slot');
  const isLegacy = slot === 'mobile-bg' || slot === 'desktop-bg' || slot === 'logo';
  if (!isLegacy && !isValidSplashAssetSlot(slot)) {
    return c.json({ error: 'Recurso splash inválido' }, 400);
  }
  const asset = await getSplashAssetBinary(c.env.KV, slot);
  if (!asset) {
    return c.json({ error: 'Recurso splash no configurado' }, 404);
  }
  const hasVersion = Boolean(c.req.query('v'));
  return new Response(asset.buffer, {
    headers: {
      'Content-Type': asset.contentType,
      'Cache-Control': hasVersion ? 'public, max-age=31536000, immutable' : 'public, max-age=300',
    },
  });
});
