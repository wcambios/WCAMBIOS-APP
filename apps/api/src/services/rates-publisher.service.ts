import {
  CALCULATOR_ORIGINS,
  calculateMobileRechargeCLP,
  getDefaultCalcMode,
  resolveEffectiveRateUnitLabel,
  type CountryCode,
} from '@wcambios/domain';
import {
  getAllReferenceDollars,
  getAllRoutes,
  getFlyerCountryNotes,
  getMobileRecharges,
} from '../repositories/rates.repo.ts';
import { getSystemStates, setSystemState } from '../repositories/history.repo.ts';
import { getPublicSnapshot, putPublicSnapshot } from '../repositories/kv-cache.repo.ts';
import type { AppBindings, PublicRatesSnapshot } from '../types.ts';
import { getBinanceRelayOptions } from './binance-p2p.service.ts';
import { refreshReferenceDollars } from './dollar-feeds.service.ts';

export async function buildAndStorePublicSnapshot(db: D1Database, kv: KVNamespace): Promise<PublicRatesSnapshot> {
  const [routes, dollars, states, flyerNotesRaw, recharges] = await Promise.all([
    getAllRoutes(db),
    getAllReferenceDollars(db),
    getSystemStates(db),
    getFlyerCountryNotes(db),
    getMobileRecharges(db),
  ]);

  const dollarMap = new Map(dollars.map((d) => [d.country_code, d]));
  const snapshotRoutes: PublicRatesSnapshot['routes'] = {};

  for (const route of routes) {
    const rate = route.published_rate ?? route.draft_rate;
    if (route.is_published !== 1 || !rate || rate <= 0) continue;

    const refDollar = dollarMap.get(route.dest_code);
    const effectiveCalcMode = route.published_calc_mode ?? route.calc_mode ?? getDefaultCalcMode(route.dest_code);
    const effectiveUnitLabel = resolveEffectiveRateUnitLabel(
      route.origin_code,
      route.dest_code,
      effectiveCalcMode,
      route.rate_unit_label,
    );

    snapshotRoutes[route.id] = {
      originCode: route.origin_code,
      destCode: route.dest_code,
      rate,
      decimals: route.decimals,
      calcMode: effectiveCalcMode,
      parallelDollar: refDollar?.parallel_rate ?? 1,
      officialDollar: refDollar?.official_rate ?? 1,
      euroDollar: refDollar?.euro_rate ?? 0,
      minAmountLabel: route.min_amount_label,
      rateUnitLabel: effectiveUnitLabel,
    };
  }

  const clVeRate = snapshotRoutes.CL_VE?.rate ?? 0.948;
  const mobileRechargesPublic = recharges.map((p) => ({
    carrier: p.carrier,
    amountBs: p.amountBs,
    finalClp: calculateMobileRechargeCLP(p.amountBs, clVeRate, p.fixedMarkupClp, p.roundStepClp).finalClp,
    showInFlyer: p.showInFlyer,
    sortOrder: p.sortOrder,
  }));

  const veDollar = dollarMap.get('VE');
  const publishedAt = Number(states.last_published_at) || Date.now();
  const adsUpdatedAt = Math.max(
    publishedAt,
    Number(states.last_flyers_at) || 0,
    Number(states.ads_context_updated_at) || 0,
  );
  const snapshot: PublicRatesSnapshot = {
    publishedAt,
    adsUpdatedAt,
    veDollars: veDollar
      ? {
          parallel: veDollar.parallel_rate,
          euro: veDollar.euro_rate ?? 0,
          official: veDollar.official_rate,
        }
      : undefined,
    referenceDollars: dollars.map((d) => ({
      countryCode: d.country_code,
      parallelRate: d.parallel_rate,
      officialRate: d.official_rate,
      euroRate: d.euro_rate ?? 0,
    })),
    flyerNotes: flyerNotesRaw as PublicRatesSnapshot['flyerNotes'],
    mobileRecharges: mobileRechargesPublic,
    routes: snapshotRoutes,
  };

  await putPublicSnapshot(kv, snapshot);
  return snapshot;
}

export async function ensurePublicSnapshot(env: AppBindings): Promise<PublicRatesSnapshot> {
  const cached = await getPublicSnapshot(env.KV);
  if (cached && Object.keys(cached.routes).length > 0) {
    return cached;
  }
  return buildAndStorePublicSnapshot(env.DB, env.KV);
}

export async function publishRatesToProduction(
  env: AppBindings,
  options?: { originCode?: CountryCode; refreshFeeds?: boolean },
): Promise<PublicRatesSnapshot> {
  const now = Date.now();
  const originFilter = options?.originCode;

  if (options?.refreshFeeds !== false) {
    await refreshReferenceDollars(env.DB, getBinanceRelayOptions(env));
  }

  if (originFilter) {
    const publishFlag = CALCULATOR_ORIGINS.includes(originFilter) ? 1 : 0;
    await env.DB
      .prepare(
        `UPDATE exchange_routes
         SET published_rate = COALESCE(draft_rate, published_rate),
             published_calc_mode = calc_mode,
             is_published = CASE WHEN ? = 1 THEN 1 ELSE is_published END,
             published_at = ?,
             updated_at = ?
         WHERE origin_code = ? AND dest_code != 'ES' AND draft_rate IS NOT NULL`,
      )
      .bind(publishFlag, now, now, originFilter)
      .run();
  } else {
    const placeholders = CALCULATOR_ORIGINS.map(() => '?').join(', ');
    await env.DB
      .prepare(
        `UPDATE exchange_routes
         SET published_rate = COALESCE(draft_rate, published_rate),
             published_calc_mode = calc_mode,
             is_published = CASE WHEN origin_code IN (${placeholders}) AND dest_code != 'ES' THEN 1 ELSE is_published END,
             published_at = ?,
             updated_at = ?
         WHERE draft_rate IS NOT NULL`,
      )
      .bind(...CALCULATOR_ORIGINS, now, now)
      .run();
  }

  // Leer el estado previo antes de sobreescribir last_published_at para evitar condición de carrera
  const prevStates = originFilter ? await getSystemStates(env.DB) : null;
  const stateUpdates: Promise<void>[] = [
    setSystemState(env.DB, 'last_published_at', String(now), now),
    setSystemState(env.DB, 'ads_context_updated_at', String(now), now),
  ];

  if (originFilter) {
    // Preservar la última publicación completa previa cuando un país se envía individualmente por primera vez
    if (prevStates && !prevStates.last_full_published_at && prevStates.last_published_at) {
      stateUpdates.push(setSystemState(env.DB, 'last_full_published_at', prevStates.last_published_at, now));
    }
  } else {
    stateUpdates.push(setSystemState(env.DB, 'last_full_published_at', String(now), now));
  }

  await Promise.all(stateUpdates);
  return buildAndStorePublicSnapshot(env.DB, env.KV);
}
