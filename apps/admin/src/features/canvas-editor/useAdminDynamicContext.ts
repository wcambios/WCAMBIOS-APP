import {
  calculateMobileRechargeCLP,
  getDefaultCalcMode,
  resolveEffectiveRateUnitLabel,
  type CountryCode,
  type DynamicAdsContext,
} from '@wcambios/domain';
import { useEffect, useMemo, useState } from 'react';
import { useAdminData } from '../../context/AdminDataContext.tsx';
import { adminApi } from '../../services/adminApi.ts';
import type { ExchangeRouteRow, ReferenceDollarRow, SettingsPayload } from '../../types/admin.ts';

export function buildDynamicAdsContext(params: {
  routes: ExchangeRouteRow[];
  referenceDollars: ReferenceDollarRow[];
  lastPublishedAt: number;
  adsUpdatedAt: number;
  settings: Pick<SettingsPayload, 'flyerNotes' | 'mobileRecharges'> | null;
}): DynamicAdsContext {
  const { routes, referenceDollars, lastPublishedAt, adsUpdatedAt, settings } = params;
  const clVe = routes.find((r) => r.id === 'CL_VE');
  const clVeRate = clVe?.published_rate ?? clVe?.draft_rate ?? 0.948;

  return {
    publishedAt: lastPublishedAt || Date.now(),
    adsUpdatedAt: Math.max(adsUpdatedAt || 0, lastPublishedAt || 0) || Date.now(),
    routes: routes
      .filter((r) => r.dest_code !== 'ES')
      .map((r) => {
        const effectiveCalcMode =
          r.published_rate !== null
            ? (r.published_calc_mode ?? r.calc_mode ?? getDefaultCalcMode(r.dest_code))
            : (r.calc_mode ?? getDefaultCalcMode(r.dest_code));
        return {
          originCode: r.origin_code,
          destCode: r.dest_code,
          rate: r.published_rate ?? r.draft_rate ?? 0,
          decimals: r.decimals,
          minAmountLabel: r.min_amount_label,
          rateUnitLabel: resolveEffectiveRateUnitLabel(
            r.origin_code,
            r.dest_code,
            effectiveCalcMode,
            r.rate_unit_label,
          ),
          isDraft: r.published_rate === null,
        };
      }),
    referenceDollars: referenceDollars.map((d) => ({
      countryCode: d.country_code,
      parallelRate: d.parallel_rate,
      officialRate: d.official_rate,
      euroRate: d.euro_rate,
    })),
    flyerNotes: (settings?.flyerNotes || {}) as Partial<
      Record<CountryCode, { noteBox1: string; noteBox2: string }>
    >,
    mobileRecharges: (settings?.mobileRecharges || []).map((p) => ({
      carrier: p.carrier,
      amountBs: p.amountBs,
      finalClp: calculateMobileRechargeCLP(p.amountBs, clVeRate, p.fixedMarkupClp, p.roundStepClp).finalClp,
      showInFlyer: p.showInFlyer,
      sortOrder: p.sortOrder,
    })),
  };
}

/** Construye el contexto dinámico vivo para el Constructor y la vista Publicidad en Admin. */
export function useAdminDynamicContext(): DynamicAdsContext {
  const { routes, referenceDollars, lastPublishedAt, lastFlyersAt, adsContextUpdatedAt } = useAdminData();
  const [settings, setSettings] = useState<Pick<SettingsPayload, 'flyerNotes' | 'mobileRecharges'> | null>(null);

  useEffect(() => {
    let active = true;
    adminApi
      .getSettings()
      .then((res) => {
        if (active) setSettings({ flyerNotes: res.flyerNotes, mobileRecharges: res.mobileRecharges });
      })
      .catch(() => {
        // continuar con rutas y dólares ya cargados
      });
    return () => {
      active = false;
    };
  }, [lastPublishedAt, lastFlyersAt, adsContextUpdatedAt, referenceDollars, routes]);

  return useMemo(
    () =>
      buildDynamicAdsContext({
        routes,
        referenceDollars,
        lastPublishedAt,
        adsUpdatedAt: Math.max(adsContextUpdatedAt, lastFlyersAt, lastPublishedAt),
        settings,
      }),
    [routes, referenceDollars, lastPublishedAt, lastFlyersAt, adsContextUpdatedAt, settings],
  );
}
