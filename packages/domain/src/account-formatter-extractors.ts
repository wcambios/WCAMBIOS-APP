import { formatNumberEsCL } from './formatters.ts';
import {
  BORDER_CONNECTORS,
  EXCLUDED_WORDS_NORMALIZED,
  LOWERCASE_CONNECTORS,
  ORIGIN_DEFAULT_CURRENCIES,
  PERU_ACCOUNT_PREFIXES,
  PERU_BANK_ALIASES_MAP,
  SORTED_PERU_ALIASES,
  SORTED_VENEZUELA_ALIASES,
  VENEZUELA_BANK_ALIASES_MAP,
  VENEZUELA_BANK_CODES,
  VENEZUELA_MOBILE_CARRIERS,
  buildAccentInsensitiveWordRegex,
  normalizeTextKey,
} from './account-formatter-dictionaries.ts';

export type ParseIssueField = 'numeroCuenta' | 'numeroDocumento' | 'banco' | 'nombresApellidos' | 'general';

export interface ParseIssue {
  field: ParseIssueField;
  severity: 'error' | 'warning';
  message: string;
}

export interface ExtractedAmount {
  formatted: string;
  currency: string;
  remaining: string;
}

export function extractVenezuelaAccount(
  text: string,
  allowIncompleteFallback = false,
): { account: string; bankCodeFromAccount: string; remaining: string; issues: ParseIssue[] } {
  const issues: ParseIssue[] = [];
  const regex = /(?:^|[^\d])(0[\s.\-()[\]{}]*1(?:[\s.\-()[\]{}]*\d){13,40})(?=[^\d]|$)/g;
  const matches = [...text.matchAll(regex)];

  for (const m of matches) {
    const rawCandidate = m[1].trim();
    const digits = rawCandidate.replace(/[^\d]/g, '');
    if (!digits.startsWith('01')) continue;

    if (digits.length === 20) {
      const code = digits.slice(0, 4);
      if (!VENEZUELA_BANK_CODES[code]) {
        issues.push({
          field: 'numeroCuenta',
          severity: 'error',
          message: `Código bancario ${code} no reconocido en Venezuela.`,
        });
      }
      return {
        account: digits,
        bankCodeFromAccount: VENEZUELA_BANK_CODES[code] ? code : '',
        remaining: text.replace(rawCandidate, ' '),
        issues,
      };
    }

    // Corte inteligente cuando la cuenta y la cédula vienen pegadas con un separador no numérico
    if (digits.length > 20) {
      let digitCount = 0;
      let splitIndex = -1;
      for (let i = 0; i < rawCandidate.length; i += 1) {
        if (/\d/.test(rawCandidate[i])) digitCount += 1;
        if (digitCount === 20) {
          if (i + 1 < rawCandidate.length && /[^\d]/.test(rawCandidate[i + 1])) {
            splitIndex = i + 1;
          }
          break;
        }
      }
      if (splitIndex !== -1) {
        const accountPart = rawCandidate.slice(0, splitIndex);
        const accountDigits = accountPart.replace(/[^\d]/g, '');
        const code = accountDigits.slice(0, 4);
        if (!VENEZUELA_BANK_CODES[code]) {
          issues.push({
            field: 'numeroCuenta',
            severity: 'error',
            message: `Código bancario ${code} no reconocido en Venezuela.`,
          });
        }
        return {
          account: accountDigits,
          bankCodeFromAccount: VENEZUELA_BANK_CODES[code] ? code : '',
          remaining: text.replace(accountPart, ' '),
          issues,
        };
      }
    }
  }

  if (allowIncompleteFallback) {
    for (const m of matches) {
      const rawCandidate = m[1].trim();
      const digits = rawCandidate.replace(/[^\d]/g, '');
      if (!digits.startsWith('01')) continue;
      if (digits.length > 20) {
        issues.push({
          field: 'numeroCuenta',
          severity: 'error',
          message: `Cuenta con ${digits.length} dígitos (excede los 20 dígitos de Venezuela).`,
        });
        return { account: '', bankCodeFromAccount: '', remaining: text.replace(rawCandidate, ' '), issues };
      }
      if (digits.length >= 15 && digits.length < 20) {
        issues.push({
          field: 'numeroCuenta',
          severity: 'error',
          message: `Cuenta incompleta: ${digits.length} dígitos (faltan ${20 - digits.length} para 20).`,
        });
        return { account: '', bankCodeFromAccount: '', remaining: text.replace(rawCandidate, ' '), issues };
      }
    }
  }

  return { account: '', bankCodeFromAccount: '', remaining: text, issues };
}

export function extractPeruAccount(text: string): { account: string; remaining: string } {
  const cciMatch = text.match(/(?:^|[^\d])((?:00\d|0\d{2})(?:[\s.\-()]*\d){17})(?=[^\d]|$)/);
  if (cciMatch?.[1]) {
    const cciDigits = cciMatch[1].replace(/[^\d]/g, '');
    if (cciDigits.length === 20 && !VENEZUELA_BANK_CODES[cciDigits.slice(0, 4)]) {
      return { account: cciDigits, remaining: text.replace(cciMatch[1], ' ') };
    }
  }

  const accRegex = new RegExp(`(?:^|[^\\d])((?:${PERU_ACCOUNT_PREFIXES})(?:[\\s.\\-()]*\\d){11})(?=[^\\d]|$)`);
  const accMatch = text.match(accRegex);
  if (accMatch?.[1]) {
    const digits = accMatch[1].replace(/[^\d]/g, '');
    if (digits.length === 14) {
      return { account: digits, remaining: text.replace(accMatch[1], ' ') };
    }
  }
  return { account: '', remaining: text };
}

export function extractVenezuelaPhone(text: string): { phone: string; remaining: string } {
  const phoneRegex =
    /(?:^|[^\d])((?:\+\d{1,3}[\s.\-()]*)?0?(414|424|416|426|412)(?:[\s.\-()]*\d){7})(?=[^\d]|$)/;
  const match = text.match(phoneRegex);
  if (!match?.[1]) return { phone: '', remaining: text };

  const digits = match[1].replace(/[^\d]/g, '');
  const idx = digits.search(/414|424|416|426|412/);
  if (idx === -1) return { phone: '', remaining: text };
  const normalized = `0${digits.slice(idx, idx + 10)}`;
  if (normalized.length !== 11) return { phone: '', remaining: text };

  return { phone: normalized, remaining: text.replace(match[1], ' ') };
}

export function stripDatesAndTimes(text: string): string {
  return text
    .replace(/\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/g, ' ')
    .replace(/\b\d{1,2}-\d{1,2}-\d{4}\b/g, ' ')
    .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\s*(?:AM|PM)?\b/gi, ' ')
    .replace(/fecha\s+y\s+hora/gi, ' ');
}

function parseLocalizedDecimal(numStr: string): number {
  const trimmed = numStr.trim();
  if (!trimmed) return NaN;
  let normalized = trimmed;
  if (normalized.includes(',')) {
    normalized = normalized.replace(/\./g, '').replace(',', '.');
  } else if (/^\d{1,3}(\.\d{3})+$/.test(normalized)) {
    normalized = normalized.replace(/\./g, '');
  } else if (/\.\d{1,2}$/.test(normalized)) {
    normalized = normalized;
  } else {
    normalized = normalized.replace(/\./g, '');
  }
  return Number(normalized);
}

export function extractAmountAndCurrency(text: string, originCountry = 'CHILE'): ExtractedAmount {
  const amountRegex =
    /(?:(?<simbolo>\$)\s*)?(?<![\p{L}\p{N}])(?<numero>\d{1,3}(?:\.\d{3})*(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)\s*(?<multiplicador>k|mil|lucas|lukas)?\s*(?<moneda>bsf?|ves|bol[ií]vares|clp|cop|pesos?(?:\s+(?:chilenos?|colombianos?))?|pen|soles|usd|\$|d[oó]lares|verdes)?(?![\p{L}\p{N}])/giu;

  for (const match of text.matchAll(amountRegex)) {
    const groups = match.groups;
    if (!groups || (!groups.simbolo && !groups.multiplicador && !groups.moneda)) continue;

    // Evita confundir "15000000 BS" con cédula solo cuando no tiene símbolo/moneda; aquí sí hay marcador explícito
    let numericValue = parseLocalizedDecimal(groups.numero || '');
    if (!Number.isFinite(numericValue) || numericValue <= 0) continue;

    if (groups.multiplicador) {
      const mult = groups.multiplicador.toLowerCase();
      if (mult === 'k' || mult === 'mil' || mult === 'lucas' || mult === 'lukas') {
        if (numericValue <= 999) numericValue *= 1000;
      }
    }

    const hasFraction = Math.abs(numericValue - Math.trunc(numericValue)) > 1e-6;
    const formatted = formatNumberEsCL(numericValue, hasFraction ? 2 : 0, 2);

    const mon = (groups.moneda || '').toLowerCase();
    let currency = '';
    if (groups.simbolo || mon.includes('usd') || mon.includes('$') || /d[oó]lares|verdes/.test(mon)) {
      currency = 'USD';
    } else if (/bs|ves|bol/.test(mon)) {
      currency = 'VES';
    } else if (/clp|chile/.test(mon)) {
      currency = 'CLP';
    } else if (/cop|colombia/.test(mon)) {
      currency = 'COP';
    } else if (/pen|soles/.test(mon)) {
      currency = 'PEN';
    } else if (/pesos/.test(mon)) {
      currency = 'Pesos';
    } else {
      currency = ORIGIN_DEFAULT_CURRENCIES[normalizeTextKey(originCountry)] || '';
    }

    return {
      formatted,
      currency,
      remaining: text.replace(match[0], ' '),
    };
  }

  return { formatted: '', currency: '', remaining: text };
}

export function extractDocumentNumber(
  text: string,
  options: { isPeru?: boolean } = {},
): { documentNumber: string; remaining: string } {
  const prefixedRegex =
    /(?<![\p{L}\p{N}])(?:[vVeEjJpPgG][\s.\-]?|C\.?\s*I\.?[\s:.\-]?|DNI[\s:.\-]?|RIF[\s:.\-]?|CEDULA[\s:.\-]?)\s*([\d.\-]{7,13})(?![\d])/giu;
  for (const match of text.matchAll(prefixedRegex)) {
    const digits = (match[1] || '').replace(/[^\d]/g, '');
    if (digits.length >= 7 && digits.length <= 9) {
      return { documentNumber: digits, remaining: text.replace(match[0], ' ') };
    }
  }

  // Fallback numérico estricto: sin espacios internos para jamás fusionar dos números distintos
  const plainRegex = /(?<!\d)(\d{1,2}\.\d{3}\.\d{3}|\d{1,2}-\d{3}-\d{3}|\d{7,8})(?!\d)/g;
  for (const match of text.matchAll(plainRegex)) {
    const digits = match[1].replace(/[^\d]/g, '');
    const numeric = Number(digits);
    const validRange = options.isPeru ? digits.length === 8 : numeric >= 1_000_000 && numeric <= 99_999_999;
    if (validRange) {
      return { documentNumber: digits, remaining: text.replace(match[0], ' ') };
    }
  }

  return { documentNumber: '', remaining: text };
}

export function extractBankFromText(text: string): {
  vzlaCode: string;
  vzlaBankLabel: string;
  peruBankLabel: string;
  remaining: string;
} {
  let working = text;
  let vzlaCode = '';
  let vzlaBankLabel = '';
  let peruBankLabel = '';

  for (const code of Object.keys(VENEZUELA_BANK_CODES)) {
    const codeRegex = new RegExp(`(?<!\\d)${code}(?!\\d)`, 'g');
    if (codeRegex.test(working)) {
      vzlaCode = code;
      vzlaBankLabel = VENEZUELA_BANK_CODES[code];
      working = working.replace(codeRegex, ' ');
      break;
    }
  }

  for (const alias of SORTED_VENEZUELA_ALIASES) {
    const regex = buildAccentInsensitiveWordRegex(alias, true);
    const replaced = working.replace(regex, ' ');
    if (replaced !== working) {
      if (!vzlaBankLabel) {
        const mappedCode = VENEZUELA_BANK_ALIASES_MAP[alias];
        vzlaCode = mappedCode;
        vzlaBankLabel = VENEZUELA_BANK_CODES[mappedCode] || '';
      }
      working = replaced;
    }
  }

  for (const alias of SORTED_PERU_ALIASES) {
    const regex = buildAccentInsensitiveWordRegex(alias, true);
    const replaced = working.replace(regex, ' ');
    if (replaced !== working) {
      if (!peruBankLabel) {
        peruBankLabel = PERU_BANK_ALIASES_MAP[alias] || alias;
      }
      working = replaced;
    }
  }

  return { vzlaCode, vzlaBankLabel, peruBankLabel, remaining: working };
}

export function extractAccountTypeLabel(text: string): { accountType: string; remaining: string } {
  const corrienteRegex = /(?<![\p{L}\p{N}])(?:cta\.?\s+)?(?:cuenta\s+(?:de\s+)?)?c[o0]rriente(?![\p{L}\p{N}])/giu;
  const ahorroRegex = /(?<![\p{L}\p{N}])(?:cta\.?\s+)?(?:cuenta\s+(?:de\s+)?)?ahorros?(?![\p{L}\p{N}])/giu;

  const afterCorriente = text.replace(corrienteRegex, ' ');
  if (afterCorriente !== text) {
    return { accountType: 'Cuenta Corriente', remaining: afterCorriente };
  }
  const afterAhorro = text.replace(ahorroRegex, ' ');
  if (afterAhorro !== text) {
    return { accountType: 'Cuenta Ahorro', remaining: afterAhorro };
  }
  return { accountType: '', remaining: text };
}

export function cleanHolderName(raw: string, fromLabeledField: boolean): string {
  let working = raw
    .replace(/[.,?¿!¡()[\]{}:;*_\-+/\\|@#$%^&~`"']/g, ' ')
    .replace(/[^\p{L}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!working) return '';

  let tokens = working.split(' ').filter(Boolean);
  if (!fromLabeledField) {
    tokens = tokens.filter((token) => !EXCLUDED_WORDS_NORMALIZED.has(normalizeTextKey(token)));
  }

  while (tokens.length > 0 && BORDER_CONNECTORS.has(normalizeTextKey(tokens[0]))) {
    tokens.shift();
  }
  while (tokens.length > 0 && BORDER_CONNECTORS.has(normalizeTextKey(tokens[tokens.length - 1]))) {
    tokens.pop();
  }

  const seenWords = new Set<string>();
  const finalWords: string[] = [];
  for (const token of tokens) {
    const key = token.toLowerCase();
    const isConnector = LOWERCASE_CONNECTORS.has(key);
    if (!isConnector && seenWords.has(key)) continue;
    if (!isConnector) seenWords.add(key);

    if (finalWords.length > 0 && isConnector) {
      finalWords.push(key);
    } else {
      finalWords.push(token.charAt(0).toUpperCase() + token.slice(1).toLowerCase());
    }
  }

  return finalWords.join(' ').trim();
}

export function getCarrierLabelByPhone(phone: string): string {
  if (phone.length < 4) return '';
  return VENEZUELA_MOBILE_CARRIERS[phone.slice(0, 4)] || '';
}
