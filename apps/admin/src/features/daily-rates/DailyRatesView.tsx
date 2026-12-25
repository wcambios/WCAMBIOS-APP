import { getDefaultCalcMode, resolveEffectiveRateUnitLabel } from '@wcambios/domain';
import { DailyRatesBoard } from '@wcambios/ui';
import { useAdminData } from '../../context/AdminDataContext.tsx';

export function DailyRatesView() {
  const { routes, referenceDollars, lastPublishedAt } = useAdminData();

  return (
    <DailyRatesBoard
      routes={routes.map((r) => {
        const effectiveCalcMode =
          r.published_rate !== null
            ? (r.published_calc_mode ?? r.calc_mode ?? getDefaultCalcMode(r.dest_code))
            : (r.calc_mode ?? getDefaultCalcMode(r.dest_code));
        return {
          id: r.id,
          originCode: r.origin_code,
          destCode: r.dest_code,
          rate: r.published_rate ?? r.draft_rate,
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
      })}
      referenceDollars={referenceDollars.map((d) => ({
        countryCode: d.country_code,
        parallelRate: d.parallel_rate,
        officialRate: d.official_rate,
        euroRate: d.euro_rate,
      }))}
      lastPublishedAt={lastPublishedAt}
    />
  );
}
