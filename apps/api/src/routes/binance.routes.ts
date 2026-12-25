import { Hono } from 'hono';
import { z } from 'zod';
import {
  PartialSyncResolveSchema,
  PinBodySchema,
  UnstableActivateSchema,
  UsdtPriceRowSchema,
  parseChileDateTimeSeconds,
} from '@wcambios/domain';
import { requireAdminAuth } from '../middlewares/master-auth.ts';
import { verifyGeneralPin } from '../middlewares/pin-guard.ts';
import {
  getBinanceRunDetail,
  type BinanceDetailSource,
  type UnstableCronAlertPayload,
} from '../repositories/binance-detail-kv.repo.ts';
import {
  getAllP2PHistoryOrdered,
  getLatestP2PHistory,
  getP2PHistoryBatches,
  getP2PHistoryBatchesByDate,
  getP2PHistoryBatchesByDateRange,
  getP2PHistoryByBatch,
  getP2PHistoryByDateRange,
  getP2PHistoryDates,
  getSystemStates,
  setSystemState,
} from '../repositories/history.repo.ts';
import { clearAllManualRates, getAllCountries, getAllRoutes } from '../repositories/rates.repo.ts';
import {
  BinanceP2PSyncIncompleteError,
  getBinanceRelayOptions,
  recalculateRoutesFromD1,
  resolvePartialBinanceSync,
  syncBinanceP2P,
} from '../services/binance-p2p.service.ts';
import { publishRatesToProduction } from '../services/rates-publisher.service.ts';
import type { AppBindings } from '../types.ts';

export const binanceRoutes = new Hono<{ Bindings: AppBindings }>();

binanceRoutes.use('*', requireAdminAuth);

binanceRoutes.get('/history', async (c) => {
  const requestedBatch = c.req.query('batchId')?.trim();
  const requestedDate = c.req.query('date')?.trim();
  const startDate = c.req.query('startDate')?.trim();
  const endDate = c.req.query('endDate')?.trim();
  const viewMode = c.req.query('mode')?.trim();

  let rangeBounds: { startMs: number; endMs: number } | null = null;
  if (startDate || endDate) {
    const startStr = startDate || endDate || '';
    const endStr = endDate || startDate || '';
    const sStart = parseChileDateTimeSeconds(`${startStr} 00:00:00`) ?? 0;
    const sEnd = (parseChileDateTimeSeconds(`${startStr} 23:59:59`) ?? Date.now()) + 999;
    const eStart = parseChileDateTimeSeconds(`${endStr} 00:00:00`) ?? 0;
    const eEnd = (parseChileDateTimeSeconds(`${endStr} 23:59:59`) ?? Date.now()) + 999;
    rangeBounds = { startMs: Math.min(sStart, eStart), endMs: Math.max(sEnd, eEnd) };
  }

  const [batches, availableDates, countries, states] = await Promise.all([
    rangeBounds
      ? getP2PHistoryBatchesByDateRange(c.env.DB, rangeBounds.startMs, rangeBounds.endMs)
      : requestedDate
        ? getP2PHistoryBatchesByDate(c.env.DB, requestedDate)
        : getP2PHistoryBatches(c.env.DB),
    getP2PHistoryDates(c.env.DB),
    getAllCountries(c.env.DB),
    getSystemStates(c.env.DB),
  ]);

  let history;
  if (requestedBatch) {
    history = await getP2PHistoryByBatch(c.env.DB, requestedBatch);
  } else if (rangeBounds) {
    history = await getP2PHistoryByDateRange(c.env.DB, rangeBounds.startMs, rangeBounds.endMs);
  } else if (requestedDate) {
    if (viewMode === 'table') {
      const startMs = parseChileDateTimeSeconds(`${requestedDate} 00:00:00`) ?? 0;
      const endMs = (parseChileDateTimeSeconds(`${requestedDate} 23:59:59`) ?? Date.now()) + 999;
      history = await getP2PHistoryByDateRange(c.env.DB, startMs, endMs);
    } else {
      history = batches[0]?.batch_id ? await getP2PHistoryByBatch(c.env.DB, batches[0].batch_id) : [];
    }
  } else if (viewMode === 'table') {
    history = await getAllP2PHistoryOrdered(c.env.DB);
  } else {
    history = await getLatestP2PHistory(c.env.DB);
  }

  return c.json({
    history,
    batches,
    availableDates,
    countries,
    lastSyncAt: states.last_p2p_sync_at || '',
  });
});

binanceRoutes.get('/detail', async (c) => {
  const sourceParam = c.req.query('source')?.trim();
  const source: BinanceDetailSource = sourceParam === 'unstable' ? 'unstable' : 'manual';
  const detail = await getBinanceRunDetail(c.env.KV, source);
  return c.json({ source, detail });
});

binanceRoutes.post('/sync', async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = PinBodySchema.safeParse(body);
  if (!parsed.success || !(await verifyGeneralPin(c.env, parsed.data.pin))) {
    return c.json({ error: 'PIN general incorrecto' }, 403);
  }

  try {
    const syncResult = await syncBinanceP2P(c.env.DB, {
      ...getBinanceRelayOptions(c.env),
      kv: c.env.KV,
      source: 'manual',
      allowPartial: true,
    });
    const [history, countries, routes] = await Promise.all([
      getLatestP2PHistory(c.env.DB),
      getAllCountries(c.env.DB),
      getAllRoutes(c.env.DB),
    ]);
    return c.json({
      ok: true,
      syncResult: {
        batchId: syncResult.batchId,
        reports: syncResult.reports,
        updatedCountries: syncResult.updatedCountries,
        partialCountries: syncResult.partialCountries,
        failures: syncResult.failures,
      },
      detail: syncResult.detail,
      history,
      countries,
      routes,
    });
  } catch (err) {
    if (err instanceof BinanceP2PSyncIncompleteError) {
      console.warn('[binance-sync] Muestra incompleta:', JSON.stringify(err.failures));
      return c.json({ error: err.message, code: 'P2P_INCOMPLETE_SAMPLE', failures: err.failures }, 422);
    }
    console.error('[binance-sync] Error inesperado:', err);
    throw err;
  }
});

binanceRoutes.post('/sync/resolve-partial', async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = PartialSyncResolveSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Decisiones inválidas' }, 400);
  }
  if (!(await verifyGeneralPin(c.env, parsed.data.pin))) {
    return c.json({ error: 'PIN general incorrecto' }, 403);
  }

  const resolved = await resolvePartialBinanceSync(c.env.DB, c.env.KV, parsed.data.decisions);
  const [history, countries, routes] = await Promise.all([
    getLatestP2PHistory(c.env.DB),
    getAllCountries(c.env.DB),
    getAllRoutes(c.env.DB),
  ]);
  return c.json({
    ok: true,
    appliedCountries: resolved.appliedCountries,
    detail: resolved.detail,
    history,
    countries,
    routes,
  });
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

  const syncRes = await syncBinanceP2P(c.env.DB, {
    ...getBinanceRelayOptions(c.env),
    kv: c.env.KV,
    source: 'unstable',
    allowPartial: true,
  });

  const now = Date.now();
  if (syncRes.failures.length > 0) {
    const alert: UnstableCronAlertPayload = {
      alertId: syncRes.batchId,
      timestamp: syncRes.detail.startedAt,
      createdAt: now,
      reason:
        syncRes.updatedCountries > 0
          ? `Se actualizaron ${syncRes.updatedCountries} países completos; se mantuvo el valor anterior en los países con muestra incompleta.`
          : 'Ningún país alcanzó los 10/10 anuncios válidos; no se activó la publicación.',
      items: syncRes.failures,
    };
    await setSystemState(c.env.DB, 'unstable_last_alert', JSON.stringify(alert), now);
  }

  if (syncRes.updatedCountries === 0) {
    return c.json(
      {
        error: 'Ningún país alcanzó los 10/10 anuncios válidos; revisa Detalle Binance → Tasas Inestables.',
        code: 'P2P_INCOMPLETE_SAMPLE',
        failures: syncRes.failures,
      },
      422,
    );
  }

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
    partialCountries: syncRes.partialCountries,
  });
});

binanceRoutes.post('/unstable/alert-ack', async (c) => {
  const body = await c.req.json().catch(() => null);
  const alertId = typeof body?.alertId === 'string' ? body.alertId.trim() : '';
  if (!alertId) {
    return c.json({ error: 'alertId inválido' }, 400);
  }
  await setSystemState(c.env.DB, 'unstable_alert_ack_id', alertId, Date.now());
  return c.json({ ok: true, alertId });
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
