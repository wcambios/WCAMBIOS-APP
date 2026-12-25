export type CountryCode = 'CL' | 'VE' | 'CO' | 'PE' | 'AR' | 'EC' | 'US' | 'PA' | 'ES';
export type CalcRegime = 'VE_DUAL' | 'STANDARD_FIAT' | 'USD_INVERTED';
export type CalcMode = 'MULTIPLY' | 'DIVIDE';
export type OperationMode = 'SEND_ORIGIN' | 'RECEIVE_USD' | 'RECEIVE_DEST';

export interface CountryMetadata {
  code: CountryCode;
  name: string;
  currencyCode: string;
  displayCurrencyCode: string;
  currencyLabel: string;
  flag: string;
  calcRegime: CalcRegime;
  operationalBanks: string;
  ceilToIntegerOnPay: boolean;
}

export const COUNTRIES: Record<CountryCode, CountryMetadata> = {
  CL: {
    code: 'CL',
    name: 'CHILE',
    currencyCode: 'CLP',
    displayCurrencyCode: 'CLP',
    currencyLabel: 'Pesos Chilenos',
    flag: '🇨🇱',
    calcRegime: 'STANDARD_FIAT',
    operationalBanks: 'Recibes por Estado, Santander, BCI, Falabella, Banco de Chile y todos los bancos.',
    ceilToIntegerOnPay: true,
  },
  VE: {
    code: 'VE',
    name: 'VENEZUELA',
    currencyCode: 'VES',
    displayCurrencyCode: 'BS',
    currencyLabel: 'Bolívares',
    flag: '🇻🇪',
    calcRegime: 'VE_DUAL',
    operationalBanks: 'Recibes por Banesco, Venezuela, Mercantil, Provincial, Pago Móvil y todos los bancos.',
    ceilToIntegerOnPay: false,
  },
  CO: {
    code: 'CO',
    name: 'COLOMBIA',
    currencyCode: 'COP',
    displayCurrencyCode: 'COP',
    currencyLabel: 'Pesos Colombianos',
    flag: '🇨🇴',
    calcRegime: 'STANDARD_FIAT',
    operationalBanks: 'Recibes por Bancolombia y Nequi.',
    ceilToIntegerOnPay: true,
  },
  PE: {
    code: 'PE',
    name: 'PERU',
    currencyCode: 'PEN',
    displayCurrencyCode: 'SOL',
    currencyLabel: 'Soles',
    flag: '🇵🇪',
    calcRegime: 'STANDARD_FIAT',
    operationalBanks: 'Recibes por BCP, Yape y Plin.',
    ceilToIntegerOnPay: false,
  },
  AR: {
    code: 'AR',
    name: 'ARGENTINA',
    currencyCode: 'ARS',
    displayCurrencyCode: 'ARS',
    currencyLabel: 'Pesos Argentinos',
    flag: '🇦🇷',
    calcRegime: 'STANDARD_FIAT',
    operationalBanks: 'Recibes por Brubank, Santander, BBVA, Banco Nacional y todos los bancos.',
    ceilToIntegerOnPay: true,
  },
  EC: {
    code: 'EC',
    name: 'ECUADOR',
    currencyCode: 'USD',
    displayCurrencyCode: 'USD',
    currencyLabel: 'Dólares',
    flag: '🇪🇨',
    calcRegime: 'USD_INVERTED',
    operationalBanks: 'Recibes por Pichincha y Guayaquil.',
    ceilToIntegerOnPay: false,
  },
  US: {
    code: 'US',
    name: 'EEUU',
    currencyCode: 'USD',
    displayCurrencyCode: 'USD',
    currencyLabel: 'Dólares',
    flag: '🇺🇸',
    calcRegime: 'USD_INVERTED',
    operationalBanks: 'Recibes por Zelle.',
    ceilToIntegerOnPay: false,
  },
  PA: {
    code: 'PA',
    name: 'PANAMA',
    currencyCode: 'PAB',
    displayCurrencyCode: 'PAB',
    currencyLabel: 'PAB',
    flag: '🇵🇦',
    calcRegime: 'USD_INVERTED',
    operationalBanks: 'Recibes por Banesco Panamá, General, Scotiabank.',
    ceilToIntegerOnPay: false,
  },
  ES: {
    code: 'ES',
    name: 'ESPAÑA',
    currencyCode: 'EUR',
    displayCurrencyCode: 'EUR',
    currencyLabel: 'Euros',
    flag: '🇪🇸',
    calcRegime: 'USD_INVERTED',
    operationalBanks: 'Transferencia SEPA / Bizum.',
    ceilToIntegerOnPay: false,
  },
};

export const CALCULATOR_ORIGINS: CountryCode[] = ['CL', 'VE', 'CO', 'PE', 'US'];
export const CALCULATOR_DESTINATIONS: CountryCode[] = ['CL', 'VE', 'CO', 'PE', 'AR', 'EC', 'US', 'PA'];
export const MATRIX_ORIGINS: CountryCode[] = ['CL', 'VE', 'CO', 'PE', 'AR', 'US'];
export const UPDATER_ORIGINS: CountryCode[] = ['CL', 'VE', 'CO', 'PE', 'AR', 'EC', 'US', 'PA'];
export const ALL_COUNTRY_ORDER: CountryCode[] = ['CL', 'VE', 'CO', 'PE', 'AR', 'EC', 'US', 'PA', 'ES'];

// Orden exacto de destinos en TASA FINAL por país origen
export const MATRIX_DEST_ORDER: Record<CountryCode, CountryCode[]> = {
  CL: ['VE', 'CO', 'PE', 'AR', 'EC', 'US', 'PA', 'ES'],
  VE: ['CL', 'CO', 'PE', 'AR', 'EC', 'US', 'PA', 'ES'],
  CO: ['VE', 'CL', 'PE', 'AR', 'EC', 'US', 'PA', 'ES'],
  PE: ['VE', 'CL', 'CO', 'AR', 'EC', 'US', 'PA', 'ES'],
  AR: ['CL', 'VE', 'CO', 'PE', 'EC', 'US', 'PA', 'ES'],
  EC: ['CL', 'VE', 'CO', 'PE', 'AR', 'US', 'PA', 'ES'],
  US: ['CL', 'VE', 'CO', 'PE', 'AR', 'EC', 'PA', 'ES'],
  PA: ['CL', 'VE', 'CO', 'PE', 'AR', 'EC', 'US', 'ES'],
  ES: ['CL', 'VE', 'CO', 'PE', 'AR', 'EC', 'US', 'PA'],
};

export function sortRoutesForOrigin<T extends { dest_code?: string; destCode?: string }>(
  originCode: CountryCode,
  routes: T[],
): T[] {
  const order = MATRIX_DEST_ORDER[originCode] || ALL_COUNTRY_ORDER;
  const rankMap = new Map<string, number>(order.map((code, idx) => [code, idx]));
  return [...routes].sort(
    (a, b) =>
      (rankMap.get(a.dest_code ?? a.destCode ?? '') ?? 99) -
      (rankMap.get(b.dest_code ?? b.destCode ?? '') ?? 99),
  );
}

export function getAmountInputPrompt(originCode: CountryCode, destCode: CountryCode, mode: OperationMode): string {
  const origin = COUNTRIES[originCode];
  const dest = COUNTRIES[destCode];
  if (mode === 'SEND_ORIGIN') {
    return `Ingresa el monto en ${origin.currencyLabel} que deseas enviar:`;
  }
  if (mode === 'RECEIVE_USD') {
    if (dest.calcRegime === 'USD_INVERTED') {
      return 'Ingresa el monto en Dólares que deseas recibir:';
    }
    return `Ingresa el monto en Dólares (Recibirás su equivalente en ${dest.currencyLabel}):`;
  }
  return `Ingresa el monto en ${dest.currencyLabel} que deseas recibir:`;
}

// NO ELIMINAR: helper conservado para reactivar en el futuro el texto descriptivo completo en el botón de "Recibir Dólares"
export function formatReceiveUsdEquivalenceLabel(destCode: CountryCode): string {
  const dest = COUNTRIES[destCode];
  if (!dest || dest.calcRegime === 'USD_INVERTED') return 'Recibir Dólares';
  return `Recibir Dólares (Recibes su equivalente en ${dest.currencyLabel})`;
}

export const COUNTRY_NAME_TO_CODE: Record<string, CountryCode> = Object.values(COUNTRIES).reduce(
  (acc, c) => {
    acc[c.name] = c.code;
    return acc;
  },
  {} as Record<string, CountryCode>,
);

export function getAvailableOperations(originCode: CountryCode, destCode: CountryCode): { mode: OperationMode; label: string }[] {
  const origin = COUNTRIES[originCode];
  const dest = COUNTRIES[destCode];
  if (!origin || !dest) return [];

  if (dest.calcRegime === 'USD_INVERTED') {
    return [
      { mode: 'SEND_ORIGIN', label: `Enviar ${origin.currencyLabel}` },
      { mode: 'RECEIVE_USD', label: 'Recibir Dólares' },
    ];
  }
  return [
    { mode: 'SEND_ORIGIN', label: `Enviar ${origin.currencyLabel}` },
    // NO ELIMINAR la función formatReceiveUsdEquivalenceLabel; por requerimiento del usuario el botón muestra solo 'Recibir Dólares' pero su lógica extendida se reutilizará más adelante
    { mode: 'RECEIVE_USD', label: 'Recibir Dólares' },
    { mode: 'RECEIVE_DEST', label: `Recibir ${dest.currencyLabel}` },
  ];
}

const SINGULAR_CURRENCY_LABEL: Record<CountryCode, string> = {
  CL: 'Peso Chileno',
  VE: 'Bolívar',
  CO: 'Peso Colombiano',
  PE: 'Sol',
  AR: 'Peso Argentino',
  EC: 'Dólar',
  US: 'Dólar',
  PA: 'PAB',
  ES: 'Euro',
};

export function getDefaultCalcMode(destCode: CountryCode): CalcMode {
  return COUNTRIES[destCode]?.calcRegime === 'USD_INVERTED' ? 'DIVIDE' : 'MULTIPLY';
}

/** Devuelve la etiqueta de unidad coherente con el modo de cálculo (MULTIPLY / DIVIDE) de la ruta. */
export function resolveEffectiveRateUnitLabel(
  originCode: CountryCode,
  destCode: CountryCode,
  calcMode: CalcMode | null | undefined,
  fallbackLabel: string,
): string {
  const effectiveMode = calcMode ?? getDefaultCalcMode(destCode);
  if (effectiveMode === getDefaultCalcMode(destCode)) {
    return fallbackLabel;
  }
  const originMeta = COUNTRIES[originCode];
  const destMeta = COUNTRIES[destCode];
  if (!originMeta || !destMeta) return fallbackLabel;
  if (effectiveMode === 'DIVIDE') {
    return `${originMeta.currencyLabel} x ${SINGULAR_CURRENCY_LABEL[destCode]}`;
  }
  return `${destMeta.currencyLabel} x ${SINGULAR_CURRENCY_LABEL[originCode]}`;
}
