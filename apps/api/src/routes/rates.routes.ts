import { Hono } from 'hono';
import {
  CALCULATOR_ORIGINS,
  CountryCodeSchema,
  MatrixUpdatePayloadSchema,
  PinBodySchema,
  RouteCalcModeUpdateSchema,
  calculateRouteMetrics,
  getDefaultCalcMode,
} from '@wcambios/domain';
import { requireAdminAuth } from '../middlewares/master-auth.ts';
import { verifyCountryCalculatorPin, verifyGeneralPin } from '../middlewares/pin-guard.ts';
import { getSystemStates } from '../repositories/history.repo.ts';
import { getAdCatalog } from '../repositories/ads-kv.repo.ts';
import { getBrandLogoMeta, getBrandSplashConfig } from '../repositories/kv-cache.repo.ts';
import {
  clearAllManualRates,
  getAllCountries,
  getAllReferenceDollars,
  getAllRoutes,
} from '../repositories/rates.repo.ts';
import { recalculateRoutesFromD1 } from '../services/binance-p2p.service.ts';
import { publishRatesToProduction } from '../services/rates-publisher.service.ts';
import type { AppBindings } from '../types.ts';

export const ratesRoutes = new Hono<{ Bindings: AppBindings }>();

ratesRoutes.use('*', requireAdminAuth);

ratesRoutes.get('/calculator-state', async (c) => {
  const [countries, routes, dollars, states, brandMeta, brandSplash, adCatalog] = await Promise.all([
    getAllCountries(c.env.DB),
    getAllRoutes(c.env.DB),
    getAllReferenceDollars(c.env.DB),
    getSystemStates(c.env.DB),
    getBrandLogoMeta(c.env.KV),
    getBrandSplashConfig(c.env.KV),
    getAdCatalog(c.env.KV),
  ]);
  return c.json({
    countries,
    routes,
    referenceDollars: dollars,
    lastPublishedAt: Number(states.last_published_at) || 0,
    lastFullPublishedAt: Number(states.last_full_published_at ?? states.last_published_at) || 0,
    lastP2PSyncAt: states.last_p2p_sync_at || '',
    lastFlyersAt: Number(states.last_flyers_at) || 0,
    adsContextUpdatedAt: Math.max(
      Number(states.last_published_at) || 0,
      Number(states.last_flyers_at) || 0,
      Number(states.ads_context_updated_at) || 0,
    ),
    brandLogoUpdatedAt: brandMeta?.logoUpdatedAt || 0,
    brandSplash,
    adCampaigns: adCatalog.campaigns,
    unstable: {
      active: states.unstable_active === 'true',
      intervalMinutes: Number(states.unstable_interval_min) || 15,
      lastRun: Number(states.unstable_last_run) || 0,
      activatedAt: Number(states.unstable_activated_at) || 0,
      deactivatedAt: Number(states.unstable_deactivated_at) || 0,
    },
    unstableAlert: (() => {
      try {
        if (!states.unstable_last_alert) return null;
        const parsed = JSON.parse(states.unstable_last_alert) as { alertId?: string };
        if (!parsed?.alertId || parsed.alertId === states.unstable_alert_ack_id) return null;
        return parsed;
      } catch {
        return null;
      }
    })(),
  });
});

ratesRoutes.get('/updater/matrix', async (c) => {
  const [countries, routes, dollars, states] = await Promise.all([
    getAllCountries(c.env.DB),
    getAllRoutes(c.env.DB),
    getAllReferenceDollars(c.env.DB),
    getSystemStates(c.env.DB),
  ]);
  return c.json({ countries, routes, referenceDollars: dollars, states });
});

ratesRoutes.put('/updater/matrix/:originCode', async (c) => {
  const originParsed = CountryCodeSchema.safeParse(c.req.param('originCode'));
  if (!originParsed.success) {
    return c.json({ error: 'Código de país inválido' }, 400);
  }
  const originCode = originParsed.data;

  const body = await c.req.json().catch(() => null);
  const parsed = MatrixUpdatePayloadSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Payload inválido', details: parsed.error.flatten() }, 400);
  }

  const { generalProfitPct, routes: routeInputs, publishToCalculator, pin } = parsed.data;
  if (publishToCalculator) {
    if (!CALCULATOR_ORIGINS.includes(originCode)) {
      return c.json({ error: 'Este país origen no se publica en la calculadora pública' }, 400);
    }
    const ok = pin ? await verifyCountryCalculatorPin(c.env, originCode, pin) : false;
    if (!ok) {
      return c.json({ error: 'PIN operativo incorrecto para enviar a calculadora' }, 403);
    }
  }

  const [countries, existingRoutes] = await Promise.all([getAllCountries(c.env.DB), getAllRoutes(c.env.DB)]);
  const countryMap = new Map(countries.map((row) => [row.code, row]));
  const existingMap = new Map(existingRoutes.map((row) => [row.id, row]));
  const originCountry = countryMap.get(originCode);
  if (!originCountry) {
    return c.json({ error: 'País origen no encontrado' }, 404);
  }

  const now = Date.now();
  const statements: D1PreparedStatement[] = [
    c.env.DB
      .prepare('UPDATE countries SET general_profit_pct = ?, updated_at = ? WHERE code = ?')
      .bind(generalProfitPct, now, originCode),
  ];

  for (const inp of routeInputs) {
    const current = existingMap.get(inp.id);
    if (!current || current.origin_code !== originCode) continue;
    const destCountry = countryMap.get(current.dest_code);

    const metrics =
      originCountry.usdt_buy_price && destCountry?.usdt_sell_price
        ? calculateRouteMetrics({
            originCode,
            destCode: current.dest_code,
            originMinSend: originCountry.min_send_amount,
            originUsdtBuy: originCountry.usdt_buy_price,
            destUsdtSell: destCountry.usdt_sell_price,
            generalProfitPct,
            individualProfitPct: inp.individualProfitPct,
            decimals: inp.decimals,
            manualRate: inp.manualRate,
            calcMode: inp.calcMode ?? current.calc_mode ?? getDefaultCalcMode(current.dest_code),
          })
        : {
            autoRate: current.auto_rate,
            draftRate: inp.manualRate ?? current.draft_rate,
            effectiveProfitPct: current.effective_profit_pct,
          };

    const nextCalcMode = inp.calcMode ?? current.calc_mode ?? getDefaultCalcMode(current.dest_code);

    statements.push(
      c.env.DB
        .prepare(
          `UPDATE exchange_routes SET
            individual_profit_pct = ?,
            decimals = ?,
            calc_mode = ?,
            manual_rate = ?,
            auto_rate = ?,
            draft_rate = ?,
            effective_profit_pct = ?,
            updated_at = ?
          WHERE id = ?`,
        )
        .bind(
          inp.individualProfitPct,
          inp.decimals,
          nextCalcMode,
          inp.manualRate,
          metrics.autoRate,
          metrics.draftRate,
          metrics.effectiveProfitPct,
          now,
          inp.id,
        ),
    );
  }

  await c.env.DB.batch(statements);

  let snapshot = null;
  if (publishToCalculator) {
    snapshot = await publishRatesToProduction(c.env, { originCode, refreshFeeds: true });
  }

  const updatedRoutes = await getAllRoutes(c.env.DB);
  return c.json({
    ok: true,
    published: publishToCalculator,
    publishedAt: snapshot?.publishedAt ?? null,
    routes: updatedRoutes,
  });
});

// Persiste al instante el tipo de cálculo (× / ÷) en borrador, limpia Tasa Manual y recalcula solo esa ruta
ratesRoutes.patch('/updater/routes/:id/calc-mode', async (c) => {
  const routeId = c.req.param('id').trim();
  const body = await c.req.json().catch(() => null);
  const parsed = RouteCalcModeUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Modo de cálculo inválido' }, 400);
  }

  const [countries, existingRoutes] = await Promise.all([getAllCountries(c.env.DB), getAllRoutes(c.env.DB)]);
  const current = existingRoutes.find((r) => r.id === routeId);
  if (!current) {
    return c.json({ error: 'Ruta no encontrada' }, 404);
  }

  const countryMap = new Map(countries.map((row) => [row.code, row]));
  const originCountry = countryMap.get(current.origin_code);
  const destCountry = countryMap.get(current.dest_code);
  const nextCalcMode = parsed.data.calcMode;
  const now = Date.now();

  const metrics =
    originCountry?.usdt_buy_price && destCountry?.usdt_sell_price
      ? calculateRouteMetrics({
          originCode: current.origin_code,
          destCode: current.dest_code,
          originMinSend: originCountry.min_send_amount,
          originUsdtBuy: originCountry.usdt_buy_price,
          destUsdtSell: destCountry.usdt_sell_price,
          generalProfitPct: originCountry.general_profit_pct,
          individualProfitPct: current.individual_profit_pct,
          decimals: current.decimals,
          manualRate: null,
          calcMode: nextCalcMode,
        })
      : {
          autoRate: current.auto_rate,
          draftRate: null,
          effectiveProfitPct: current.effective_profit_pct,
        };

  await c.env.DB
    .prepare(
      `UPDATE exchange_routes SET
        calc_mode = ?,
        manual_rate = NULL,
        auto_rate = ?,
        draft_rate = ?,
        effective_profit_pct = ?,
        updated_at = ?
      WHERE id = ?`,
    )
    .bind(nextCalcMode, metrics.autoRate, metrics.draftRate, metrics.effectiveProfitPct, now, routeId)
    .run();

  const routes = await getAllRoutes(c.env.DB);
  const updatedRoute = routes.find((r) => r.id === routeId) ?? null;
  return c.json({
    ok: true,
    route: updatedRoute,
    routes,
  });
});

ratesRoutes.post('/updater/publish', async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = PinBodySchema.safeParse(body);
  if (!parsed.success || !(await verifyGeneralPin(c.env, parsed.data.pin))) {
    return c.json({ error: 'PIN general incorrecto' }, 403);
  }
  const snapshot = await publishRatesToProduction(c.env, { refreshFeeds: true });
  const routes = await getAllRoutes(c.env.DB);
  return c.json({ ok: true, publishedAt: snapshot.publishedAt, routes });
});

ratesRoutes.post('/updater/clear-manual', async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = PinBodySchema.safeParse(body);
  if (!parsed.success || !(await verifyGeneralPin(c.env, parsed.data.pin))) {
    return c.json({ error: 'PIN general incorrecto' }, 403);
  }
  const now = Date.now();
  await clearAllManualRates(c.env.DB, now);
  await recalculateRoutesFromD1(c.env.DB, now);
  const routes = await getAllRoutes(c.env.DB);
  return c.json({ ok: true, routes });
});
