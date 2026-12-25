import { COUNTRIES, getDefaultCalcMode, type CalcMode, type CalcRegime, type CountryCode, type OperationMode } from './countries.ts';
import { truncDecimals } from './formatters.ts';

const DECIMALS = 2;
const PM_DISCOUNT = 0.997;
const PM_SURCHARGE = 1.003;

export type DollarRateType = 'PARALLEL' | 'EURO' | 'OFFICIAL';

export interface QuoteInput {
  originCode: CountryCode;
  destCode: CountryCode;
  mode: OperationMode;
  amount: number;
  rate: number;
  parallelDollar: number;
  officialDollar: number;
  euroDollar?: number;
  minAmountLabel: string;
  rateUnitLabel: string;
  calcMode?: CalcMode;
}

export interface QuoteVariant {
  amountToPay: number;
  amountReceived: number;
  amountReceivedPagoMovil: number;
  amountToPayPagoMovil: number;
  amountToPayPagoMovilMessage: number;
  eqUsdParallel: number;
  eqUsdOfficial: number;
  eqUsdEuro: number;
  eqUsdParallelPagoMovil: number;
  eqUsdOfficialPagoMovil: number;
  eqUsdEuroPagoMovil: number;
}

export interface QuoteResult {
  originCode: CountryCode;
  destCode: CountryCode;
  mode: OperationMode;
  calcRegime: CalcRegime;
  calcMode: CalcMode;
  hasOfficialToggle: boolean;
  rate: number;
  parallelDollar: number;
  officialDollar: number;
  euroDollar: number;
  originCurrencyCode: string;
  destCurrencyLabel: string;
  destCurrencyCode: string;
  destName: string;
  operationalBanks: string;
  minAmountLabel: string;
  rateUnitLabel: string;
  parallel: QuoteVariant;
  official?: QuoteVariant;
  euro?: QuoteVariant;
}

function roundByOrigin(value: number, originCode: CountryCode): number {
  if (!Number.isFinite(value)) return 0;
  if (COUNTRIES[originCode].ceilToIntegerOnPay) {
    return Math.ceil(value);
  }
  return Math.ceil(value * 100) / 100;
}

function safeDiv(a: number, b: number): number {
  return b !== 0 ? a / b : 0;
}

function buildVeVariant(
  amountToPay: number,
  destAmountRaw: number,
  rate: number,
  parallelDollar: number,
  officialDollar: number,
  euroDollar: number,
  originCode: CountryCode,
  exactDestReceived = false,
  isDivide = false,
): QuoteVariant {
  const amountReceived = exactDestReceived ? destAmountRaw : truncDecimals(destAmountRaw, DECIMALS);
  const amountReceivedPagoMovil = truncDecimals(destAmountRaw * PM_DISCOUNT, DECIMALS);
  const pmGross = destAmountRaw * PM_SURCHARGE;
  const amountToPayPagoMovilMessage = roundByOrigin(isDivide ? pmGross * rate : safeDiv(pmGross, rate), originCode);

  return {
    amountToPay,
    amountReceived,
    amountReceivedPagoMovil,
    amountToPayPagoMovil: amountToPay,
    amountToPayPagoMovilMessage,
    eqUsdParallel: truncDecimals(safeDiv(destAmountRaw, parallelDollar), DECIMALS),
    eqUsdOfficial: truncDecimals(safeDiv(destAmountRaw, officialDollar), DECIMALS),
    eqUsdEuro: euroDollar > 0 ? truncDecimals(safeDiv(destAmountRaw, euroDollar), DECIMALS) : 0,
    eqUsdParallelPagoMovil: truncDecimals(safeDiv(amountReceivedPagoMovil, parallelDollar), DECIMALS),
    eqUsdOfficialPagoMovil: truncDecimals(safeDiv(amountReceivedPagoMovil, officialDollar), DECIMALS),
    eqUsdEuroPagoMovil: euroDollar > 0 ? truncDecimals(safeDiv(amountReceivedPagoMovil, euroDollar), DECIMALS) : 0,
  };
}

function buildEmptyVariant(): QuoteVariant {
  return {
    amountToPay: 0,
    amountReceived: 0,
    amountReceivedPagoMovil: 0,
    amountToPayPagoMovil: 0,
    amountToPayPagoMovilMessage: 0,
    eqUsdParallel: 0,
    eqUsdOfficial: 0,
    eqUsdEuro: 0,
    eqUsdParallelPagoMovil: 0,
    eqUsdOfficialPagoMovil: 0,
    eqUsdEuroPagoMovil: 0,
  };
}

export function calculateExchangeQuote(input: QuoteInput): QuoteResult {
  const {
    originCode,
    destCode,
    mode,
    amount,
    rate,
    parallelDollar,
    officialDollar,
    minAmountLabel,
    rateUnitLabel,
  } = input;
  const euroDollar = input.euroDollar ?? 0;

  const originMeta = COUNTRIES[originCode];
  const destMeta = COUNTRIES[destCode];
  const regime = destMeta.calcRegime;
  const effectiveCalcMode: CalcMode = input.calcMode ?? getDefaultCalcMode(destCode);
  const isDivide = effectiveCalcMode === 'DIVIDE';
  const originToDest = (originAmt: number) => (isDivide ? safeDiv(originAmt, rate) : originAmt * rate);
  const destToOrigin = (destAmt: number) => (isDivide ? destAmt * rate : safeDiv(destAmt, rate));
  const hasOfficialToggle = regime === 'VE_DUAL' && mode === 'RECEIVE_USD';

  let parallel: QuoteVariant = buildEmptyVariant();
  let official: QuoteVariant | undefined;
  let euro: QuoteVariant | undefined;

  if (mode === 'SEND_ORIGIN') {
    if (regime === 'VE_DUAL') {
      parallel = buildVeVariant(amount, originToDest(amount), rate, parallelDollar, officialDollar, euroDollar, originCode, false, isDivide);
    } else if (regime === 'STANDARD_FIAT') {
      const destRaw = originToDest(amount);
      const received = truncDecimals(destRaw, DECIMALS);
      parallel = {
        ...buildEmptyVariant(),
        amountToPay: amount,
        amountReceived: received,
        eqUsdParallel: truncDecimals(safeDiv(destRaw, parallelDollar), DECIMALS),
        eqUsdOfficial: truncDecimals(safeDiv(destRaw, officialDollar), DECIMALS),
      };
    } else {
      const received = truncDecimals(originToDest(amount), DECIMALS);
      parallel = {
        ...buildEmptyVariant(),
        amountToPay: amount,
        amountReceived: received,
        eqUsdParallel: truncDecimals(safeDiv(received, parallelDollar), DECIMALS),
      };
    }
  } else if (mode === 'RECEIVE_USD') {
    if (regime === 'VE_DUAL') {
      const bsPar = amount * parallelDollar;
      const payPar = roundByOrigin(destToOrigin(bsPar), originCode);
      parallel = {
        ...buildVeVariant(payPar, bsPar, rate, parallelDollar, officialDollar, euroDollar, originCode, false, isDivide),
        eqUsdParallel: amount,
      };

      const bsOf = amount * officialDollar;
      const payOf = roundByOrigin(destToOrigin(bsOf), originCode);
      official = {
        ...buildVeVariant(payOf, bsOf, rate, parallelDollar, officialDollar, euroDollar, originCode, false, isDivide),
        eqUsdOfficial: amount,
      };

      if (euroDollar > 0) {
        const bsEur = amount * euroDollar;
        const payEur = roundByOrigin(destToOrigin(bsEur), originCode);
        euro = {
          ...buildVeVariant(payEur, bsEur, rate, parallelDollar, officialDollar, euroDollar, originCode, false, isDivide),
          eqUsdEuro: amount,
        };
      }
    } else if (regime === 'STANDARD_FIAT') {
      const destRaw = amount * parallelDollar;
      parallel = {
        ...buildEmptyVariant(),
        amountToPay: roundByOrigin(destToOrigin(destRaw), originCode),
        amountReceived: truncDecimals(destRaw, DECIMALS),
        eqUsdParallel: amount,
        eqUsdOfficial: officialDollar > 0 ? truncDecimals(safeDiv(destRaw, officialDollar), DECIMALS) : 0,
      };
    } else {
      parallel = {
        ...buildEmptyVariant(),
        amountToPay: roundByOrigin(destToOrigin(amount), originCode),
        amountReceived: amount,
      };
    }
  } else if (mode === 'RECEIVE_DEST') {
    if (regime === 'VE_DUAL') {
      const pay = roundByOrigin(destToOrigin(amount), originCode);
      parallel = buildVeVariant(pay, amount, rate, parallelDollar, officialDollar, euroDollar, originCode, true, isDivide);
    } else if (regime === 'STANDARD_FIAT') {
      parallel = {
        ...buildEmptyVariant(),
        amountToPay: roundByOrigin(destToOrigin(amount), originCode),
        amountReceived: amount,
        eqUsdParallel: truncDecimals(safeDiv(amount, parallelDollar), DECIMALS),
        eqUsdOfficial: officialDollar > 0 ? truncDecimals(safeDiv(amount, officialDollar), DECIMALS) : 0,
      };
    }
  }

  return {
    originCode,
    destCode,
    mode,
    calcRegime: regime,
    calcMode: effectiveCalcMode,
    hasOfficialToggle,
    rate,
    parallelDollar,
    officialDollar,
    euroDollar,
    originCurrencyCode: originMeta.displayCurrencyCode,
    destCurrencyLabel: destMeta.currencyLabel,
    destCurrencyCode: destMeta.displayCurrencyCode,
    destName: destMeta.name,
    operationalBanks: destMeta.operationalBanks,
    minAmountLabel,
    rateUnitLabel,
    parallel,
    official,
    euro,
  };
}
