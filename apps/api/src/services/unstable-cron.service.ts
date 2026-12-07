import { clearAllManualRates } from '../repositories/rates.repo.ts';
import { getSystemStates, setSystemState } from '../repositories/history.repo.ts';
import type { AppBindings } from '../types.ts';
import { recalculateRoutesFromD1, syncBinanceP2P } from './binance-p2p.service.ts';
import { publishRatesToProduction } from './rates-publisher.service.ts';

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

  await syncBinanceP2P(env.DB);
  await clearAllManualRates(env.DB, now);
  await recalculateRoutesFromD1(env.DB, now);
  await publishRatesToProduction(env, { refreshFeeds: true });
  await setSystemState(env.DB, 'unstable_last_run', String(now), now);

  return { executed: true };
}
