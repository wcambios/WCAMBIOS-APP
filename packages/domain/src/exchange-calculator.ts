import { COUNTRIES, type CalcRegime, type CountryCode, type OperationMode } from './countries.ts';
import { truncDecimals } from './formatters.ts';

const DECIMALS = 2;
const PM_DISCOUNT = 0.997;
const PM_SURCHARGE = 1.003;

export interface QuoteInput {
  originCode: CountryCode;
  destCode: CountryCode;
  mode: OperationMode;
  amount: number;
  rate: number;
  parallelDollar: number;
  officialDollar: number;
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
  eqUsdParallelPagoMovil: number;
  eqUsdOfficialPagoMovil: number;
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
  originCurrencyCode: string;
  destCurrencyLabel: string;
  destCurrencyCode: string;
  destName: string;
  minAmountLabel: string;
  rateUnitLabel: string;
  parallel: QuoteVariant;
  official?: QuoteVariant;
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
    eqUsdParallel: truncDecimals(safeDiv(amountReceived, parallelDollar), DECIMALS),
    eqUsdOfficial: truncDecimals(safeDiv(amountReceived, officialDollar), DECIMALS),
    eqUsdParallelPagoMovil: truncDecimals(safeDiv(amountReceivedPagoMovil, parallelDollar), DECIMALS),
    eqUsdOfficialPagoMovil: truncDecimals(safeDiv(amountReceivedPagoMovil, officialDollar), DECIMALS),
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
    eqUsdParallelPagoMovil: 0,
    eqUsdOfficialPagoMovil: 0,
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

  const originMeta = COUNTRIES[originCode];
  const destMeta = COUNTRIES[destCode];
  const regime = destMeta.calcRegime;
  const hasOfficialToggle = regime === 'VE_DUAL' && mode === 'RECEIVE_USD';

  let parallel: QuoteVariant = buildEmptyVariant();
  let official: QuoteVariant | undefined;

  if (mode === 'SEND_ORIGIN') {
    if (regime === 'VE_DUAL') {
      parallel = buildVeVariant(amount, amount * rate, rate, parallelDollar, officialDollar, originCode);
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
        ...buildVeVariant(payPar, bsPar, rate, parallelDollar, officialDollar, originCode),
        eqUsdParallel: amount,
      };

      const bsOf = amount * officialDollar;
      const payOf = roundByOrigin(safeDiv(bsOf, rate), originCode);
      official = {
        ...buildVeVariant(payOf, bsOf, rate, parallelDollar, officialDollar, originCode),
        eqUsdOfficial: amount,
      };
    } else if (regime === 'STANDARD_FIAT') {
      const destRaw = amount * parallelDollar;
      parallel = {
        ...buildEmptyVariant(),
        amountToPay: roundByOrigin(safeDiv(destRaw, rate), originCode),
        amountReceived: truncDecimals(destRaw, DECIMALS),
        eqUsdParallel: amount,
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
      parallel = buildVeVariant(pay, amount, rate, parallelDollar, officialDollar, originCode, true);
    } else if (regime === 'STANDARD_FIAT') {
      parallel = {
        ...buildEmptyVariant(),
        amountToPay: roundByOrigin(safeDiv(amount, rate), originCode),
        amountReceived: amount,
        eqUsdParallel: truncDecimals(safeDiv(amount, parallelDollar), DECIMALS),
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
    originCurrencyCode: originMeta.displayCurrencyCode,
    destCurrencyLabel: destMeta.currencyLabel,
    destCurrencyCode: destMeta.displayCurrencyCode,
    destName: destMeta.name,
    minAmountLabel,
    rateUnitLabel,
    parallel,
    official,
  };
}
