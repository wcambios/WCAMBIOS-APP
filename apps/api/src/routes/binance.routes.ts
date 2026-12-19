import { Hono } from 'hono';
import { z } from 'zod';
import { PinBodySchema, UnstableActivateSchema, UsdtPriceRowSchema } from '@wcambios/domain';
import { requireAdminAuth } from '../middlewares/master-auth.ts';
import { verifyGeneralPin } from '../middlewares/pin-guard.ts';
import {
  getLatestP2PHistory,
  getP2PHistoryBatches,
  getP2PHistoryBatchesByDate,
  getP2PHistoryByBatch,
  getP2PHistoryDates,
  getSystemStates,
  setSystemState,
} from '../repositories/history.repo.ts';
import { clearAllManualRates, getAllCountries, getAllRoutes } from '../repositories/rates.repo.ts';
import {
  BinanceP2PSyncIncompleteError,
  getBinanceRelayOptions,
  recalculateRoutesFromD1,
  syncBinanceP2P,
} from '../services/binance-p2p.service.ts';
import { publishRatesToProduction } from '../services/rates-publisher.service.ts';
import type { AppBindings } from '../types.ts';

export const binanceRoutes = new Hono<{ Bindings: AppBindings }>();

binanceRoutes.use('*', requireAdminAuth);

binanceRoutes.get('/history', async (c) => {
  const requestedBatch = c.req.query('batchId')?.trim();
  const requestedDate = c.req.query('date')?.trim();
  const [batches, availableDates, countries, states] = await Promise.all([
    requestedDate
      ? getP2PHistoryBatchesByDate(c.env.DB, requestedDate)
      : getP2PHistoryBatches(c.env.DB),
    getP2PHistoryDates(c.env.DB),
    getAllCountries(c.env.DB),
    getSystemStates(c.env.DB),
  ]);

  const history = requestedBatch
    ? await getP2PHistoryByBatch(c.env.DB, requestedBatch)
    : requestedDate
      ? (batches[0]?.batch_id ? await getP2PHistoryByBatch(c.env.DB, batches[0].batch_id) : [])
      : await getLatestP2PHistory(c.env.DB);

  return c.json({
    history,
    batches,
    availableDates,
    countries,
    lastSyncAt: states.last_p2p_sync_at || '',
  });
});

binanceRoutes.post('/sync', async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = PinBodySchema.safeParse(body);
  if (!parsed.success || !(await verifyGeneralPin(c.env, parsed.data.pin))) {
    return c.json({ error: 'PIN general incorrecto' }, 403);
  }

  try {
    const syncResult = await syncBinanceP2P(c.env.DB, getBinanceRelayOptions(c.env));
    const [history, countries, routes] = await Promise.all([
      getLatestP2PHistory(c.env.DB),
      getAllCountries(c.env.DB),
      getAllRoutes(c.env.DB),
    ]);
    return c.json({ ok: true, syncResult, history, countries, routes });
  } catch (err) {
    if (err instanceof BinanceP2PSyncIncompleteError) {
      console.warn('[binance-sync] Muestra incompleta:', JSON.stringify(err.failures));
      return c.json({ error: err.message, code: 'P2P_INCOMPLETE_SAMPLE', failures: err.failures }, 422);
    }
    console.error('[binance-sync] Error inesperado:', err);
    throw err;
  }
});

binanceRoutes.get('/usdt', async (c) => {
  const countries = await getAllCountries(c.env.DB);
  return c.json({ countries });
});

const UsdtBatchSchema = z.object({
  rows: z.array(UsdtPriceRowSchema).min(1),
});

binanceRoutes.put('/usdt', async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = UsdtBatchSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Datos de USDT inválidos', details: parsed.error.flatten() }, 400);
  }
  const now = Date.now();
  const statements = parsed.data.rows.map((row) =>
    c.env.DB
      .prepare(
        `UPDATE countries
         SET min_send_amount = ?, usdt_spread = ?, usdt_buy_price = ?, usdt_sell_price = ?, updated_at = ?
         WHERE code = ?`,
      )
      .bind(row.minSendAmount, row.usdtSpread, row.usdtBuyPrice, row.usdtSellPrice, now, row.code),
  );
  await c.env.DB.batch(statements);
  await recalculateRoutesFromD1(c.env.DB, now);
  const [countries, routes] = await Promise.all([getAllCountries(c.env.DB), getAllRoutes(c.env.DB)]);
  return c.json({ ok: true, countries, routes });
});

binanceRoutes.get('/unstable', async (c) => {
  const states = await getSystemStates(c.env.DB);
  return c.json({
    active: states.unstable_active === 'true',
    intervalMinutes: Number(states.unstable_interval_min) || 15,
    lastRun: Number(states.unstable_last_run) || 0,
    activatedAt: Number(states.unstable_activated_at) || 0,
    deactivatedAt: Number(states.unstable_deactivated_at) || 0,
  });
});

binanceRoutes.post('/unstable/activate', async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = UnstableActivateSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Parámetros inválidos' }, 400);
  }
  if (!(await verifyGeneralPin(c.env, parsed.data.pin))) {
    return c.json({ error: 'PIN general incorrecto' }, 403);
  }

  try {
    await syncBinanceP2P(c.env.DB, getBinanceRelayOptions(c.env));
  } catch (err) {
    if (err instanceof BinanceP2PSyncIncompleteError) {
      console.warn('[binance-sync] Modo inestable abortado (muestra incompleta):', JSON.stringify(err.failures));
      return c.json({ error: err.message, code: 'P2P_INCOMPLETE_SAMPLE', failures: err.failures }, 422);
    }
    console.error('[binance-sync] Error inesperado en modo inestable:', err);
    throw err;
  }

  const now = Date.now();
  await setSystemState(c.env.DB, 'unstable_active', 'true', now);
  await setSystemState(c.env.DB, 'unstable_interval_min', String(parsed.data.intervalMinutes), now);
  await setSystemState(c.env.DB, 'unstable_activated_at', String(now), now);

  await clearAllManualRates(c.env.DB, now);
  await recalculateRoutesFromD1(c.env.DB, now);
  const snapshot = await publishRatesToProduction(c.env, { refreshFeeds: true });
  await setSystemState(c.env.DB, 'unstable_last_run', String(now), now);

  return c.json({
    ok: true,
    active: true,
    intervalMinutes: parsed.data.intervalMinutes,
    publishedAt: snapshot.publishedAt,
    activatedAt: now,
  });
});

binanceRoutes.post('/unstable/deactivate', async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = PinBodySchema.safeParse(body);
  if (!parsed.success || !(await verifyGeneralPin(c.env, parsed.data.pin))) {
    return c.json({ error: 'PIN general incorrecto' }, 403);
  }
  const now = Date.now();
  await setSystemState(c.env.DB, 'unstable_active', 'false', now);
  await setSystemState(c.env.DB, 'unstable_deactivated_at', String(now), now);
  return c.json({ ok: true, active: false, deactivatedAt: now });
});
