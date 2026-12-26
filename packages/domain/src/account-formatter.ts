import {
  ACCOUNT_FIELD_LABELS,
  PERU_BANK_ALIASES,
  VENEZUELA_BANK_ALIASES,
  VENEZUELA_BANK_CODES,
  VENEZUELA_MOBILE_CARRIERS,
  normalizeTextKey,
} from './account-formatter-dictionaries.ts';
import {
  cleanHolderName,
  extractAccountTypeLabel,
  extractAmountAndCurrency,
  extractBankFromText,
  extractDocumentNumber,
  extractPeruAccount,
  extractVenezuelaAccount,
  extractVenezuelaPhone,
  getCarrierLabelByPhone,
  stripDatesAndTimes,
  type ParseIssue,
  type ParseIssueField,
} from './account-formatter-extractors.ts';

export {
  PERU_BANK_ALIASES,
  VENEZUELA_BANK_ALIASES,
  VENEZUELA_BANK_CODES,
  VENEZUELA_MOBILE_CARRIERS,
};
export type { ParseIssue, ParseIssueField };

export type AccountDetectedMode = 'Venezuela' | 'VenezuelaPagoMovil' | 'Peru' | '';

export interface ParsedAccountBlock {
  pais: AccountDetectedMode;
  banco: string;
  numeroCuenta: string;
  numeroDocumento: string;
  nombresApellidos: string;
  tipoCuenta: string;
  amountFormatted: string | null;
  amountCurrency: string | null;
  issues: ParseIssue[];
}

export interface FormattedAccountResult extends ParsedAccountBlock {
  datosLimpios: string;
  detectedBlocks: ParsedAccountBlock[];
}

const SECTION_HEADER_REGEX = /^\s*(?:pago\s+m[oó]vil|transferencia|cuenta\s+bancaria|datos\s+(?:bancarios|de\s+pago|pago\s+m[oó]vil))\s*:?\s*$/i;
const HAS_VZLA_ACCOUNT_HINT = /(?:^|[^\d])0[\s.\-()[\]{}]*1(?:[\s.\-()[\]{}]*\d){13,40}(?=[^\d]|$)/;
const HAS_VZLA_PHONE_HINT = /(?:^|[^\d])(?:\+\d{1,3}[\s.\-()]*)?0?(?:414|424|416|426|412)(?:[\s.\-()]*\d){7}(?=[^\d]|$)/;

function isAmountOnlyOrEmptySegment(segment: string): boolean {
  const withoutDates = stripDatesAndTimes(segment);
  const amount = extractAmountAndCurrency(withoutDates, 'CHILE');
  if (!amount.formatted) return false;
  const leftover = amount.remaining.replace(/[\s.,:;!?()[\]{}\-+$]/g, '').trim();
  return leftover.length === 0;
}

function splitIntoCandidateBlocks(rawInput: string): {
  segments: string[];
  sharedAmountSegments: string[];
} {
  const lines = rawInput.split(/\r?\n/);
  const rawSegments: string[] = [];
  let buffer: string[] = [];

  const flush = () => {
    const joined = buffer.join('\n').trim();
    if (joined) rawSegments.push(joined);
    buffer = [];
  };

  for (const line of lines) {
    if (!line.trim()) {
      flush();
      continue;
    }
    if (SECTION_HEADER_REGEX.test(line)) {
      flush();
      buffer.push(line);
      continue;
    }
    buffer.push(line);
  }
  flush();

  if (rawSegments.length <= 1) {
    return { segments: [rawInput.trim()], sharedAmountSegments: [] };
  }

  // Separa segmentos que solo traen monto (ej: "\n\n1,5 k") para propagarlos sin crear un Bloque #3 vacío
  const sharedAmountSegments: string[] = [];
  const mainSegments: string[] = [];
  for (const seg of rawSegments) {
    if (isAmountOnlyOrEmptySegment(seg)) {
      sharedAmountSegments.push(seg);
    } else {
      mainSegments.push(seg);
    }
  }

  // Solo divide en bloques separados cuando al menos 2 segmentos distintos tienen cuenta VE o teléfono PM
  const accSegIndices = new Set<number>();
  const phoneSegIndices = new Set<number>();
  mainSegments.forEach((seg, idx) => {
    if (HAS_VZLA_ACCOUNT_HINT.test(seg)) accSegIndices.add(idx);
    if (HAS_VZLA_PHONE_HINT.test(seg)) phoneSegIndices.add(idx);
  });

  const hasSeparateAccAndPhone =
    mainSegments.length >= 2 &&
    accSegIndices.size > 0 &&
    phoneSegIndices.size > 0 &&
    [...accSegIndices].some((aIdx) => [...phoneSegIndices].some((pIdx) => aIdx !== pIdx));

  if (hasSeparateAccAndPhone) {
    return { segments: mainSegments, sharedAmountSegments };
  }

  return { segments: [mainSegments.join('\n\n') || rawInput.trim()], sharedAmountSegments };
}

interface LabeledFields {
  nombre: string;
  banco: string;
  documento: string;
  cuenta: string;
  telefono: string;
  tipo: string;
  monto: string;
  unlabeledLines: string[];
}

function extractLabeledFields(segment: string): LabeledFields {
  const result: LabeledFields = {
    nombre: '',
    banco: '',
    documento: '',
    cuenta: '',
    telefono: '',
    tipo: '',
    monto: '',
    unlabeledLines: [],
  };

  for (const rawLine of segment.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const match = /^([^:]{1,30}):\s*(.+)$/.exec(line);
    if (match) {
      const labelKey = normalizeTextKey(match[1])
        .replace(/[.\-_]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      const fieldKind = ACCOUNT_FIELD_LABELS[labelKey];
      if (fieldKind) {
        const value = match[2].trim();
        result[fieldKind] = result[fieldKind] ? `${result[fieldKind]} ${value}` : value;
        continue;
      }
    }
    result.unlabeledLines.push(line);
  }

  return result;
}

function parseSingleSegment(segment: string, originCountry: string): ParsedAccountBlock[] {
  const labeled = extractLabeledFields(segment);
  const unlabeledText = labeled.unlabeledLines.join(' ').replace(/\s+/g, ' ').trim();
  const fullPool = [labeled.cuenta, labeled.telefono, labeled.documento, labeled.banco, labeled.tipo, labeled.monto, unlabeledText]
    .filter(Boolean)
    .join(' ');

  const issues: ParseIssue[] = [];

  // 1. Extraer cuenta VE, teléfono PM y cuenta PE antes de fechas/montos/cédula
  const vzlaAccFromLabeled = labeled.cuenta ? extractVenezuelaAccount(labeled.cuenta, false) : null;
  const vzlaAcc = vzlaAccFromLabeled?.account
    ? { ...vzlaAccFromLabeled, remaining: [vzlaAccFromLabeled.remaining, unlabeledText].filter(Boolean).join(' ') }
    : extractVenezuelaAccount(fullPool, false);

  let workingAfterIds = vzlaAcc.remaining;
  const vzlaPhoneFromLabeled = labeled.telefono ? extractVenezuelaPhone(labeled.telefono) : null;
  const vzlaPhone = vzlaPhoneFromLabeled?.phone
    ? { ...vzlaPhoneFromLabeled, remaining: workingAfterIds }
    : extractVenezuelaPhone(workingAfterIds);
  workingAfterIds = vzlaPhone.remaining;

  const peruAcc = !vzlaAcc.account ? extractPeruAccount(workingAfterIds) : { account: '', remaining: workingAfterIds };
  workingAfterIds = peruAcc.remaining;

  // 2. Retirar fechas, horas y monto/moneda antes de extraer cédula para evitar falsos positivos
  const cleanedDates = stripDatesAndTimes(workingAfterIds);
  const amountFromLabeled = labeled.monto ? extractAmountAndCurrency(labeled.monto, originCountry) : null;
  const amountRes = amountFromLabeled?.formatted
    ? { formatted: amountFromLabeled.formatted, currency: amountFromLabeled.currency, remaining: cleanedDates }
    : extractAmountAndCurrency(cleanedDates, originCountry);
  workingAfterIds = amountRes.remaining;

  // 3. Extraer banco (primero desde etiqueta, luego desde texto residual)
  const bankFromLabeled = labeled.banco ? extractBankFromText(labeled.banco) : null;
  const bankFromText = extractBankFromText(workingAfterIds);
  const vzlaCodeFromText = bankFromLabeled?.vzlaCode || bankFromText.vzlaCode;
  const vzlaBankFromText = bankFromLabeled?.vzlaBankLabel || bankFromText.vzlaBankLabel;
  const peruBankLabel = bankFromLabeled?.peruBankLabel || bankFromText.peruBankLabel;
  workingAfterIds = bankFromText.remaining;

  const isPeruContext = Boolean(peruBankLabel || peruAcc.account);

  // 4. Extraer cédula / RIF / DNI (prioridad a campo etiquetado)
  const docFromLabeled = labeled.documento ? extractDocumentNumber(labeled.documento, { isPeru: isPeruContext }) : null;
  const docRes = docFromLabeled?.documentNumber
    ? { documentNumber: docFromLabeled.documentNumber, remaining: workingAfterIds }
    : extractDocumentNumber(workingAfterIds, { isPeru: isPeruContext });
  workingAfterIds = docRes.remaining;

  // 5. Fallback para detectar cuenta venezolana incompleta (15-19) o con exceso (>20 dígitos)
  let fallbackAccountIssues: ParseIssue[] = [];
  if (!vzlaAcc.account && !peruAcc.account) {
    const incompleteCheck = extractVenezuelaAccount(labeled.cuenta || workingAfterIds, true);
    fallbackAccountIssues = incompleteCheck.issues;
    if (incompleteCheck.remaining !== (labeled.cuenta || workingAfterIds) && !labeled.cuenta) {
      workingAfterIds = incompleteCheck.remaining;
    }
  }

  // 6. Tipo de cuenta (tolerando "c0rriente" y "ahorros")
  const typeFromLabeled = labeled.tipo ? extractAccountTypeLabel(labeled.tipo) : null;
  const typeRes = typeFromLabeled?.accountType
    ? { accountType: typeFromLabeled.accountType, remaining: workingAfterIds }
    : extractAccountTypeLabel(workingAfterIds);
  workingAfterIds = typeRes.remaining;

  // 7. Nombre del titular (prioridad a etiqueta; si no, residuo limpio Unicode)
  const labeledName = labeled.nombre ? cleanHolderName(labeled.nombre, true) : '';
  const residualName = cleanHolderName(workingAfterIds, false);
  const holderName = labeledName || residualName;

  // Validar discrepancia entre código 01XX de la cuenta y nombre de banco escrito
  const resolvedVzlaBank = vzlaAcc.bankCodeFromAccount
    ? VENEZUELA_BANK_CODES[vzlaAcc.bankCodeFromAccount]
    : vzlaBankFromText;
  if (vzlaAcc.bankCodeFromAccount && vzlaCodeFromText && vzlaCodeFromText !== vzlaAcc.bankCodeFromAccount) {
    issues.push({
      field: 'banco',
      severity: 'warning',
      message: `El texto menciona ${VENEZUELA_BANK_CODES[vzlaCodeFromText]}, pero la cuenta pertenece a ${VENEZUELA_BANK_CODES[vzlaAcc.bankCodeFromAccount]}.`,
    });
  }

  const amountFormatted = amountRes.formatted || null;
  const amountCurrency = amountRes.currency || null;
  const blocks: ParsedAccountBlock[] = [];

  if (vzlaAcc.account) {
    blocks.push({
      pais: 'Venezuela',
      banco: resolvedVzlaBank || '',
      numeroCuenta: vzlaAcc.account,
      numeroDocumento: docRes.documentNumber,
      nombresApellidos: holderName,
      tipoCuenta: typeRes.accountType,
      amountFormatted,
      amountCurrency,
      issues: [...vzlaAcc.issues, ...issues],
    });
  }

  if (vzlaPhone.phone) {
    const carrier = getCarrierLabelByPhone(vzlaPhone.phone);
    // Si coexiste cuenta VE en el mismo bloque, usar el banco de texto si se mencionó, si no el resuelto o la operadora
    const pmBank = vzlaBankFromText || resolvedVzlaBank || carrier;
    blocks.push({
      pais: 'VenezuelaPagoMovil',
      banco: pmBank,
      numeroCuenta: vzlaPhone.phone,
      numeroDocumento: docRes.documentNumber,
      nombresApellidos: holderName,
      tipoCuenta: typeRes.accountType,
      amountFormatted,
      amountCurrency,
      issues: vzlaAcc.account ? [] : [...issues],
    });
  }

  if (blocks.length === 0) {
    const fallbackPais: AccountDetectedMode = isPeruContext
      ? 'Peru'
      : vzlaBankFromText || fallbackAccountIssues.length > 0
        ? 'Venezuela'
        : '';
    blocks.push({
      pais: fallbackPais,
      banco: isPeruContext ? peruBankLabel : vzlaBankFromText,
      numeroCuenta: peruAcc.account,
      numeroDocumento: docRes.documentNumber,
      nombresApellidos: holderName,
      tipoCuenta: typeRes.accountType,
      amountFormatted,
      amountCurrency,
      issues: [...fallbackAccountIssues, ...issues],
    });
  }

  return blocks;
}

export function formatRawAccountText(rawInput: string, originCountry = 'CHILE'): FormattedAccountResult {
  const cleanRaw = rawInput.trim();
  const datosLimpios = cleanRaw.replace(/\s+/g, ' ').trim();
  if (!cleanRaw) {
    const emptyBlock: ParsedAccountBlock = {
      pais: '',
      banco: '',
      numeroCuenta: '',
      numeroDocumento: '',
      nombresApellidos: '',
      tipoCuenta: '',
      amountFormatted: null,
      amountCurrency: null,
      issues: [],
    };
    return { ...emptyBlock, datosLimpios: '', detectedBlocks: [emptyBlock] };
  }

  const { segments, sharedAmountSegments } = splitIntoCandidateBlocks(cleanRaw);
  const rawDetected = segments.flatMap((seg) => parseSingleSegment(seg, originCountry));

  // Propaga un monto huérfano (ej. "\n\n1,5 k") a todos los bloques de cuenta/pago móvil sin crear un bloque extra
  let sharedAmount: { formatted: string; currency: string } | null = null;
  for (const amtSeg of sharedAmountSegments) {
    const extracted = extractAmountAndCurrency(amtSeg, originCountry);
    if (extracted.formatted) {
      sharedAmount = { formatted: extracted.formatted, currency: extracted.currency };
      break;
    }
  }
  if (!sharedAmount) {
    const withAmount = rawDetected.find((b) => b.amountFormatted);
    if (withAmount?.amountFormatted) {
      sharedAmount = { formatted: withAmount.amountFormatted, currency: withAmount.amountCurrency || '' };
    }
  }

  const detectedBlocks = rawDetected.map((block) =>
    !block.amountFormatted && sharedAmount
      ? { ...block, amountFormatted: sharedAmount.formatted, amountCurrency: sharedAmount.currency || null }
      : block,
  );
  const primary = detectedBlocks[0];

  return {
    ...primary,
    datosLimpios,
    detectedBlocks,
  };
}

/** Construye el texto consolidado para Copiar Bloque y paso final de Copia Secuencia (`CI:` y `\n\nMonto`). */
export function buildFormattedAccountBlock(fields: {
  accountNumber: string;
  documentNumber: string;
  holderName: string;
  bankName: string;
  accountType: string;
  amountText?: string;
}): string {
  const lines: string[] = [];
  if (!isInvalidAccountValue(fields.accountNumber)) lines.push(fields.accountNumber.trim());
  if (!isInvalidAccountValue(fields.documentNumber)) {
    const rawDoc = fields.documentNumber.trim();
    lines.push(/^CI\s*:/i.test(rawDoc) ? rawDoc : `CI: ${rawDoc}`);
  }
  if (!isInvalidAccountValue(fields.holderName)) lines.push(fields.holderName.trim());
  if (!isInvalidAccountValue(fields.bankName)) lines.push(fields.bankName.trim());
  if (!isInvalidAccountValue(fields.accountType)) lines.push(fields.accountType.trim());

  const body = lines.join('\n');
  const amount = (fields.amountText || '').trim();
  if (amount && body) return `${body}\n\n${amount}`;
  return body || amount;
}

export const INVALID_ACCOUNT_VALUES = [
  'NO ENCONTRADO',
  'NO ESPECIFICADO',
  'NO DETECTADO',
  'COMPANIA MOVIL NO IDENTIFICADA',
  'COMPAÑÍA MÓVIL NO IDENTIFICADA',
  'BANCO NO IDENTIFICADO',
];

export function isInvalidAccountValue(val: string | null | undefined): boolean {
  const clean = (val || '').trim().toUpperCase();
  if (!clean) return true;
  if (clean.startsWith('(CUENTA ERRADA') || clean.startsWith('(CUENTA INCOMPLETA')) return true;
  return INVALID_ACCOUNT_VALUES.includes(clean);
}

export function getAutocompleteSuggestions(): string[] {
  const list = [
    ...VENEZUELA_BANK_ALIASES,
    ...PERU_BANK_ALIASES,
    'PAGO MOVIL',
    ...Object.values(VENEZUELA_MOBILE_CARRIERS),
  ].sort();
  for (const name of Object.values(VENEZUELA_BANK_CODES)) {
    list.push(name);
  }
  for (const [code, name] of Object.entries(VENEZUELA_MOBILE_CARRIERS)) {
    list.push(`${code} ${name}`);
  }
  return Array.from(new Set(list));
}

/** Opciones para el selector de Banco / Compañía: solo códigos numéricos al frente + Pago Móvil. */
export function getBankSelectOptions(): string[] {
  const bankEntries = Object.values(VENEZUELA_BANK_CODES).sort((a, b) => a.localeCompare(b));
  const carrierEntries = Object.entries(VENEZUELA_MOBILE_CARRIERS)
    .map(([code, name]) => `${code} ${name}`)
    .sort((a, b) => a.localeCompare(b));
  return ['PAGO MOVIL', ...bankEntries, ...carrierEntries];
}
