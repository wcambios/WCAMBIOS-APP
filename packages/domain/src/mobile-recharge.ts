import { formatNumberEsCL } from './formatters.ts';

export type CarrierType = 'MOVISTAR' | 'DIGITEL' | 'MOVILNET';

export interface MobileRechargePlan {
  id?: number;
  carrier: CarrierType;
  amountBs: number;
  fixedMarkupClp: number;
  roundStepClp: number;
  showInFlyer: boolean;
  sortOrder: number;
}

export interface CalculatedRecharge {
  carrier: CarrierType;
  amountBs: number;
  baseClp: number;
  finalClp: number;
  profitPct: number;
  flyerLine: string;
}

export function calculateMobileRechargeCLP(
  amountBs: number,
  clVeRate: number,
  fixedMarkupClp = 400,
  roundStepClp = 100,
): { baseClp: number; finalClp: number; profitPct: number } {
  if (amountBs <= 0 || clVeRate <= 0) {
    return { baseClp: 0, finalClp: 0, profitPct: 0 };
  }
  const baseClp = amountBs / clVeRate;
  const withMarkup = Math.ceil(baseClp - 1e-12) + fixedMarkupClp;
  const finalClp = Math.round(withMarkup / roundStepClp) * roundStepClp;
  const profitPct = baseClp > 0 ? finalClp / baseClp - 1 : 0;
  return { baseClp, finalClp, profitPct };
}

export function buildRechargeSlideColumns(
  plans: MobileRechargePlan[],
  clVeRate: number,
): Record<CarrierType, string> {
  const result: Record<CarrierType, string> = {
    MOVISTAR: 'BS  -  CLP',
    DIGITEL: 'BS  -  CLP',
    MOVILNET: 'BS  -  CLP',
  };

  for (const carrier of ['MOVISTAR', 'DIGITEL', 'MOVILNET'] as const) {
    const rows = plans
      .filter((p) => p.carrier === carrier && p.showInFlyer)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .slice(0, 5);

    const lines = rows.map((p) => {
      const { finalClp } = calculateMobileRechargeCLP(p.amountBs, clVeRate, p.fixedMarkupClp, p.roundStepClp);
      return `${formatNumberEsCL(p.amountBs, 0, 0)} - ${formatNumberEsCL(finalClp, 0, 0)}`;
    });
    result[carrier] = ['BS  -  CLP', ...lines].join('\n');
  }
  return result;
}
