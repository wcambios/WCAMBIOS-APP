import { COUNTRIES, type CountryCode } from './countries.ts';
import { roundUpDecimals, truncDecimals } from './formatters.ts';

export interface ZScoreResult {
  average: number | null;
  included: number[];
  excluded: number[];
  mean: number;
  stdDev: number;
}

export function calculateZScoreFilteredAverage(
  values: number[],
  sigma = 1,
  decimals = 3,
): ZScoreResult {
  if (!values || values.length < 2) {
    return { average: null, included: [], excluded: [], mean: 0, stdDev: 0 };
  }
  const n = values.length;
  const mean = values.reduce((a, b) => a + b, 0) / n;
  const variance = values.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / (n - 1);
  const stdDev = Math.sqrt(variance);

  const included: number[] = [];
  const excluded: number[] = [];

  for (const val of values) {
    if (stdDev === 0) {
      included.push(val);
      continue;
    }
    const zScore = (val - mean) / stdDev;
    if (zScore >= -sigma && zScore <= sigma) {
      included.push(val);
    } else {
      excluded.push(val);
    }
  }

  if (included.length === 0) {
    return { average: null, included, excluded: excluded.sort((a, b) => a - b), mean, stdDev };
  }

  const rawAvg = included.reduce((a, b) => a + b, 0) / included.length;
  return {
    average: truncDecimals(rawAvg, decimals),
    included,
    excluded: excluded.sort((a, b) => a - b),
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
    originCode,
    destCode,
    originMinSend,
    originUsdtBuy,
    destUsdtSell,
    generalProfitPct,
    individualProfitPct,
    decimals,
    manualRate,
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
  const destMeta = COUNTRIES[destCode];
  const originMeta = COUNTRIES[originCode];
  const isInverted = destMeta.calcRegime === 'USD_INVERTED';

  let autoRate: number;
  let draftRate: number | null;
  let clientReceives: number;

  if (isInverted) {
    const denom = usdtToSellTarget * destUsdtSell;
    if (denom <= 0) {
      return { usdtBought, usdtToSellTarget, autoRate: null, draftRate: manualRate, clientReceives: null, effectiveProfitPct: null };
    }
    autoRate = originMinSend / denom;
    const truncated = truncDecimals(autoRate, decimals);
    const rounded = roundUpDecimals(truncated, originMeta.invertedRoundUpDecimals);
    draftRate = manualRate !== null ? manualRate : rounded > 0 ? rounded : null;
    clientReceives = draftRate && draftRate > 0 ? originMinSend / draftRate : denom;
  } else {
    autoRate = (usdtToSellTarget * destUsdtSell) / originMinSend;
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
