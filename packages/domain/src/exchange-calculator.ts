import { COUNTRIES, type CalcRegime, type CountryCode, type OperationMode } from './countries.ts';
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
): QuoteVariant {
  const amountReceived = exactDestReceived ? destAmountRaw : truncDecimals(destAmountRaw, DECIMALS);
  const amountReceivedPagoMovil = truncDecimals(destAmountRaw * PM_DISCOUNT, DECIMALS);
  const amountToPayPagoMovilMessage = roundByOrigin(safeDiv(destAmountRaw * PM_SURCHARGE, rate), originCode);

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
  const hasOfficialToggle = regime === 'VE_DUAL' && mode === 'RECEIVE_USD';

  let parallel: QuoteVariant = buildEmptyVariant();
  let official: QuoteVariant | undefined;
  let euro: QuoteVariant | undefined;

  if (mode === 'SEND_ORIGIN') {
    if (regime === 'VE_DUAL') {
      parallel = buildVeVariant(amount, amount * rate, rate, parallelDollar, officialDollar, euroDollar, originCode);
    } else if (regime === 'STANDARD_FIAT') {
      const received = truncDecimals(amount * rate, DECIMALS);
      parallel = {
        ...buildEmptyVariant(),
        amountToPay: amount,
        amountReceived: received,
        eqUsdParallel: truncDecimals(safeDiv(amount * rate, parallelDollar), DECIMALS),
        eqUsdOfficial: truncDecimals(safeDiv(amount * rate, officialDollar), DECIMALS),
      };
    } else {
      const received = truncDecimals(safeDiv(amount, rate), DECIMALS);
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
      const payPar = roundByOrigin(safeDiv(bsPar, rate), originCode);
      parallel = {
        ...buildVeVariant(payPar, bsPar, rate, parallelDollar, officialDollar, euroDollar, originCode),
        eqUsdParallel: amount,
      };

      const bsOf = amount * officialDollar;
      const payOf = roundByOrigin(safeDiv(bsOf, rate), originCode);
      official = {
        ...buildVeVariant(payOf, bsOf, rate, parallelDollar, officialDollar, euroDollar, originCode),
        eqUsdOfficial: amount,
      };

      if (euroDollar > 0) {
        const bsEur = amount * euroDollar;
        const payEur = roundByOrigin(safeDiv(bsEur, rate), originCode);
        euro = {
          ...buildVeVariant(payEur, bsEur, rate, parallelDollar, officialDollar, euroDollar, originCode),
          eqUsdEuro: amount,
        };
      }
    } else if (regime === 'STANDARD_FIAT') {
      const destRaw = amount * parallelDollar;
      parallel = {
        ...buildEmptyVariant(),
        amountToPay: roundByOrigin(safeDiv(destRaw, rate), originCode),
        amountReceived: truncDecimals(destRaw, DECIMALS),
        eqUsdParallel: amount,
        eqUsdOfficial: officialDollar > 0 ? truncDecimals(safeDiv(destRaw, officialDollar), DECIMALS) : 0,
      };
    } else {
      parallel = {
        ...buildEmptyVariant(),
        amountToPay: roundByOrigin(amount * rate, originCode),
        amountReceived: amount,
      };
    }
  } else if (mode === 'RECEIVE_DEST') {
    if (regime === 'VE_DUAL') {
      const pay = roundByOrigin(safeDiv(amount, rate), originCode);
      parallel = buildVeVariant(pay, amount, rate, parallelDollar, officialDollar, euroDollar, originCode, true);
    } else if (regime === 'STANDARD_FIAT') {
      parallel = {
        ...buildEmptyVariant(),
        amountToPay: roundByOrigin(safeDiv(amount, rate), originCode),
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
