import { COUNTRIES, type CountryCode } from './countries.ts';
import type { QuoteResult } from './exchange-calculator.ts';
import { formatNumberEsCL } from './formatters.ts';

function getWhatsAppDateParts(now = new Date()): { dateStr: string; timeStr: string } {
  const day = String(now.getDate()).padStart(2, '0');
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const year = now.getFullYear();
  let hours = now.getHours();
  const minutes = String(now.getMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? 'pm' : 'am';
  hours = hours % 12 || 12;
  return {
    dateStr: `${day}/${month}/${year}`,
    timeStr: `${String(hours).padStart(2, '0')}:${minutes} ${ampm}`,
  };
}

export function buildQuoteWhatsAppMessage(
  quote: QuoteResult,
  useOfficialDollar = false,
  now = new Date(),
): string {
  const { dateStr, timeStr } = getWhatsAppDateParts(now);
  const origin = COUNTRIES[quote.originCode];
  const dest = COUNTRIES[quote.destCode];
  const variant = useOfficialDollar && quote.official ? quote.official : quote.parallel;

  if (quote.calcRegime === 'VE_DUAL') {
    return (
      `${origin.flag} *\`CAMBIO DE ${origin.name} A ${dest.name}\`* ${dest.flag}\n` +
      `*Fecha:* ${dateStr} | *Hora:* ${timeStr}\n\n` +
      `💸 *Tu pagas:* *${formatNumberEsCL(variant.amountToPay)}* ${quote.originCurrencyCode}.\n` +
      `💰 *Tu familia recibe:* *${formatNumberEsCL(variant.amountReceived)}* ${quote.destCurrencyLabel}.\n` +
      `Equivalentes a:\n` +
      `     💵 *${formatNumberEsCL(variant.eqUsdParallel)}* Dólares a Paralelo.\n` +
      `     🏛️ *${formatNumberEsCL(variant.eqUsdOfficial)}* Dólares a BCV.\n\n` +
      `📌 *\`DETALLES DE TASA:\`*\n` +
      `     ▪️ *Tasa Aplicada:* *${formatNumberEsCL(quote.rate)}* ${quote.rateUnitLabel}.\n` +
      `     ▪️ *Dólar Paralelo:* *${formatNumberEsCL(quote.parallelDollar)}* ${quote.destCurrencyLabel}.\n` +
      `     ▪️ *Precio Dólar BCV:* *${formatNumberEsCL(quote.officialDollar)}* ${quote.destCurrencyLabel}.\n\n` +
      `🚨 *\`NOTA:\`*\nSi el destino es Pago Móvil u otros bancos y deseas que reciban los *${formatNumberEsCL(variant.amountReceived)}* Bolívares completos, debes transferirnos *${formatNumberEsCL(variant.amountToPayPagoMovilMessage)}* ${quote.originCurrencyCode} para cubrir la comisión del 0,3% cobrada por el banco.\n\n` +
      `🌐 *WCAMBIOS | ¡Mejor tasa garantizada!*`
    );
  }

  if (quote.calcRegime === 'STANDARD_FIAT') {
    return (
      `${origin.flag} *\`CAMBIO DE ${origin.name} A ${dest.name}\`* ${dest.flag}\n` +
      `*Fecha:* ${dateStr} | *Hora:* ${timeStr}\n\n` +
      `💸 *Tu pagas:* *${formatNumberEsCL(variant.amountToPay)}* ${quote.originCurrencyCode}.\n` +
      `💰 *Tu familia recibe:* *${formatNumberEsCL(variant.amountReceived)}* ${quote.destCurrencyLabel}.\n` +
      `Equivalentes a:\n` +
      `     💵 *${formatNumberEsCL(variant.eqUsdParallel)}* Dólares.\n\n` +
      `📌 *\`DETALLES DE TASA:\`*\n` +
      `     ▪️ *Tasa Aplicada:* *${formatNumberEsCL(quote.rate)}* ${quote.rateUnitLabel}.\n` +
      `     ▪️ *Dólar Oficial:* *${formatNumberEsCL(quote.parallelDollar)}* ${quote.destCurrencyLabel}.\n\n` +
      `🌐 *WCAMBIOS | ¡Mejor tasa garantizada!*`
    );
  }

  return (
    `${origin.flag} *\`CAMBIO DE ${origin.name} A ${dest.name}\`* ${dest.flag}\n` +
    `*Fecha:* ${dateStr} | *Hora:* ${timeStr}\n\n` +
    `💸 *Tu pagas:* *${formatNumberEsCL(variant.amountToPay)}* ${quote.originCurrencyCode}.\n` +
    `💰 *Tu familia recibe:* *${formatNumberEsCL(variant.amountReceived)}* ${quote.destCurrencyLabel}.\n\n` +
    `📌 *\`DETALLES DE TASA:\`*\n` +
    `     ▪️ *Tasa Aplicada:* *${formatNumberEsCL(quote.rate)}* ${quote.rateUnitLabel}.\n\n` +
    `🌐 *WCAMBIOS | ¡Mejor tasa garantizada!*`
  );
}

export interface DailyRateSummary {
  originCode: CountryCode;
  destCode: CountryCode;
  rate: number;
  parallelDollar: number;
  officialDollar: number;
  minAmountLabel: string;
  rateUnitLabel: string;
}

export function buildDailyRateWhatsAppMessage(info: DailyRateSummary, now = new Date()): string {
  const { dateStr, timeStr } = getWhatsAppDateParts(now);
  const origin = COUNTRIES[info.originCode];
  const dest = COUNTRIES[info.destCode];
  let ratesSection = `     📈 *Tasa actual:* *${formatNumberEsCL(info.rate)}* ${info.rateUnitLabel}.\n`;

  if (info.destCode === 'VE') {
    if (info.parallelDollar) ratesSection += `     💵 *Dólar Paralelo:* *${formatNumberEsCL(info.parallelDollar)}* ${dest.currencyLabel}.\n`;
    if (info.officialDollar) ratesSection += `     🏛️ *Dólar BCV:* *${formatNumberEsCL(info.officialDollar)}* ${dest.currencyLabel}.\n`;
  } else if (info.destCode === 'AR') {
    if (info.parallelDollar) ratesSection += `     💵 *Dólar Blue:* *${formatNumberEsCL(info.parallelDollar)}* ${dest.currencyLabel}.\n`;
    if (info.officialDollar) ratesSection += `     🏛️ *Dólar Oficial:* *${formatNumberEsCL(info.officialDollar)}* ${dest.currencyLabel}.\n`;
  } else if (info.destCode === 'CO' || info.destCode === 'PE') {
    if (info.parallelDollar) ratesSection += `     🏛️ *Dólar Oficial:* *${formatNumberEsCL(info.parallelDollar)}* ${dest.currencyLabel}.\n`;
  }

  return (
    `${origin.flag} *\`TASA ${origin.name} A ${dest.name}\`* ${dest.flag}\n` +
    `*Fecha:* ${dateStr} | *Hora:* ${timeStr}\n\n` +
    `${ratesSection}\n` +
    `🚨 *\`NOTA:\`*\nEnvíos mínimos desde *${info.minAmountLabel}*.\n\n` +
    `🏦 ${dest.operationalBanks}\n\n` +
    `🌐 *WCAMBIOS | ¡Mejor tasa garantizada!*`
  );
}
