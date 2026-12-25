import { clearAllManualRates } from '../repositories/rates.repo.ts';
import { getSystemStates, setSystemState } from '../repositories/history.repo.ts';
import type { UnstableCronAlertPayload } from '../repositories/binance-detail-kv.repo.ts';
import type { AppBindings } from '../types.ts';
import {
  getBinanceRelayOptions,
  recalculateRoutesFromD1,
  syncBinanceP2P,
} from './binance-p2p.service.ts';
import { publishRatesToProduction } from './rates-publisher.service.ts';

const SUPABASE_KEEPALIVE_INTERVAL_MS = 24 * 60 * 60 * 1000;

export async function runSupabaseKeepAliveIfDue(env: AppBindings): Promise<{
  executed: boolean;
  reason?: string;
}> {
  const url = env.SUPABASE_KEEPALIVE_URL?.trim();
  const key = env.SUPABASE_KEEPALIVE_KEY?.trim();
  if (!url || !key) {
    return { executed: false, reason: 'not_configured' };
  }

  try {
    const states = await getSystemStates(env.DB);
    const lastPing = Number(states.supabase_last_ping_at) || 0;
    const now = Date.now();
    if (lastPing > 0 && now - lastPing < SUPABASE_KEEPALIVE_INTERVAL_MS) {
      return { executed: false, reason: 'interval_not_elapsed' };
    }

    const headers: Record<string, string> = {
      apikey: key,
      Accept: 'application/json',
    };
    if (!key.startsWith('sb_publishable_')) {
      headers.Authorization = `Bearer ${key}`;
    }

    const res = await fetch(url, { method: 'GET', headers });
    if (!res.ok) {
      console.warn(`Supabase keep-alive responded HTTP ${res.status}`);
      return { executed: false, reason: `http_${res.status}` };
    }

    await setSystemState(env.DB, 'supabase_last_ping_at', String(now), now);
    return { executed: true };
  } catch (err) {
    console.warn('Supabase keep-alive error:', err);
    return { executed: false, reason: 'network_error' };
  }
}

export async function runUnstableCronTick(env: AppBindings): Promise<{
  executed: boolean;
  reason?: string;
}> {
  const states = await getSystemStates(env.DB);
  if (states.unstable_active !== 'true') {
    return { executed: false, reason: 'unstable_mode_inactive' };
  }

  const intervalMin = Math.max(5, Number(states.unstable_interval_min) || 15);
  const lastRun = Number(states.unstable_last_run) || 0;
  const now = Date.now();
  const elapsedMin = (now - lastRun) / 60_000;

  if (lastRun > 0 && elapsedMin < intervalMin - 0.5) {
    return { executed: false, reason: 'interval_not_elapsed' };
  }

  const syncRes = await syncBinanceP2P(env.DB, {
    ...getBinanceRelayOptions(env),
    kv: env.KV,
    source: 'unstable',
    allowPartial: true,
  });

  if (syncRes.failures.length > 0) {
    const alert: UnstableCronAlertPayload = {
      alertId: syncRes.batchId,
      timestamp: syncRes.detail.startedAt,
      createdAt: now,
      reason:
        syncRes.updatedCountries > 0
          ? `Se actualizaron ${syncRes.updatedCountries} países completos; se mantuvo el valor anterior en los países con muestra incompleta.`
          : 'Ningún país alcanzó los 10/10 anuncios válidos; se conservaron los valores anteriores.',
      items: syncRes.failures,
    };
    await setSystemState(env.DB, 'unstable_last_alert', JSON.stringify(alert), now);
  }

  if (syncRes.updatedCountries === 0) {
    console.warn('Unstable cron skipped publish (0 complete countries):', syncRes.failures);
    return { executed: false, reason: 'p2p_incomplete_sample' };
  }

  await clearAllManualRates(env.DB, now);
  await recalculateRoutesFromD1(env.DB, now);
  await publishRatesToProduction(env, { refreshFeeds: true });
  await setSystemState(env.DB, 'unstable_last_run', String(now), now);

  return { executed: true };
}
