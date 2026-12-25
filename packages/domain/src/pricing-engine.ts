import { getDefaultCalcMode, type CalcMode, type CountryCode } from './countries.ts';
import { roundUpDecimals, truncDecimals } from './formatters.ts';

export interface ZScoreResult {
  average: number | null;
  included: number[];
  excluded: number[];
  includedIndices: number[];
  excludedIndices: number[];
  mean: number;
  stdDev: number;
}

export function calculateZScoreFilteredAverage(
  values: number[],
  sigma = 1,
  decimals = 3,
): ZScoreResult {
  if (!values || values.length < 2) {
    return {
      average: null,
      included: [],
      excluded: [],
      includedIndices: [],
      excludedIndices: [],
      mean: 0,
      stdDev: 0,
    };
  }
  const n = values.length;
  const mean = values.reduce((a, b) => a + b, 0) / n;
  const variance = values.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / (n - 1);
  const stdDev = Math.sqrt(variance);

  const included: number[] = [];
  const excluded: number[] = [];
  const includedIndices: number[] = [];
  const excludedIndices: number[] = [];

  for (let i = 0; i < values.length; i += 1) {
    const val = values[i];
    if (stdDev === 0) {
      included.push(val);
      includedIndices.push(i);
      continue;
    }
    const zScore = (val - mean) / stdDev;
    if (zScore >= -sigma && zScore <= sigma) {
      included.push(val);
      includedIndices.push(i);
    } else {
      excluded.push(val);
      excludedIndices.push(i);
    }
  }

  if (included.length === 0) {
    return {
      average: null,
      included,
      excluded: excluded.sort((a, b) => a - b),
      includedIndices,
      excludedIndices,
      mean,
      stdDev,
    };
  }

  const rawAvg = included.reduce((a, b) => a + b, 0) / included.length;
  return {
    average: truncDecimals(rawAvg, decimals),
    included,
    excluded: excluded.sort((a, b) => a - b),
    includedIndices,
    excludedIndices,
    mean,
    stdDev,
  };
}

export interface RouteCalculationInput {
  originCode: CountryCode;
  destCode: CountryCode;
  originMinSend: number;
  originUsdtBuy: number;
  destUsdtSell: number;
  generalProfitPct: number | null;
  individualProfitPct: number;
  decimals: number;
  manualRate: number | null;
  calcMode?: CalcMode;
}

export interface RouteCalculationOutput {
  usdtBought: number;
  usdtToSellTarget: number;
  autoRate: number | null;
  draftRate: number | null;
  clientReceives: number | null;
  effectiveProfitPct: number | null;
}

export function calculateRouteMetrics(input: RouteCalculationInput): RouteCalculationOutput {
  const {
    destCode,
    originMinSend,
    originUsdtBuy,
    destUsdtSell,
    generalProfitPct,
    individualProfitPct,
    decimals,
    manualRate,
    calcMode,
  } = input;

  if (originMinSend <= 0 || originUsdtBuy <= 0 || destUsdtSell <= 0) {
    return {
      usdtBought: 0,
      usdtToSellTarget: 0,
      autoRate: null,
      draftRate: manualRate ?? null,
      clientReceives: null,
      effectiveProfitPct: null,
    };
  }

  const usdtBought = originMinSend / originUsdtBuy;
  const margin = generalProfitPct !== null ? generalProfitPct : individualProfitPct;
  const usdtToSellTarget = usdtBought * (1 - margin);
  const effectiveCalcMode: CalcMode = calcMode ?? getDefaultCalcMode(destCode);
  const isDivide = effectiveCalcMode === 'DIVIDE';

  let autoRate: number;
  let draftRate: number | null;
  let clientReceives: number;

  if (isDivide) {
    const denom = usdtToSellTarget * destUsdtSell;
    if (denom <= 0) {
      return { usdtBought, usdtToSellTarget, autoRate: null, draftRate: manualRate, clientReceives: null, effectiveProfitPct: null };
    }
    autoRate = originMinSend / denom;
    // Al dividir, redondear siempre hacia arriba según los decimales de la fila protege la ganancia mínima
    const rounded = roundUpDecimals(autoRate, decimals);
    draftRate = manualRate !== null ? manualRate : rounded > 0 ? rounded : null;
    clientReceives = draftRate && draftRate > 0 ? originMinSend / draftRate : denom;
  } else {
    autoRate = (usdtToSellTarget * destUsdtSell) / originMinSend;
    // Al multiplicar, truncar siempre hacia abajo según los decimales de la fila protege la ganancia mínima
    const truncated = truncDecimals(autoRate, decimals);
    draftRate = manualRate !== null ? manualRate : truncated > 0 ? truncated : null;
    clientReceives = draftRate && draftRate > 0 ? originMinSend * draftRate : usdtToSellTarget * destUsdtSell;
  }

  const usdtSoldActual = clientReceives / destUsdtSell;
  const effectiveProfitPct = usdtBought > 0 ? (usdtBought - usdtSoldActual) / usdtBought : 0;

  return {
    usdtBought,
    usdtToSellTarget,
    autoRate,
    draftRate,
    clientReceives,
    effectiveProfitPct,
  };
}
