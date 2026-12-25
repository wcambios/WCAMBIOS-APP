import { CALCULATOR_ORIGINS, type CountryCode } from './countries.ts';

export function truncDecimals(value: number, decimals: number): number {
  if (!Number.isFinite(value)) return 0;
  const factor = Math.pow(10, Math.max(0, Math.trunc(decimals)));
  const epsilon = value >= 0 ? 1e-10 : -1e-10;
  return Math.trunc((value + epsilon) * factor) / factor;
}

export function roundUpDecimals(value: number, decimals: number): number {
  if (!Number.isFinite(value) || value === 0) return 0;
  const factor = Math.pow(10, Math.max(0, Math.trunc(decimals)));
  return Math.ceil((value - 1e-12) * factor) / factor;
}

const esCLNumberFormatCache = new Map<string, Intl.NumberFormat>();

function getEsCLNumberFormatter(minFractionDigits: number, maxFractionDigits: number): Intl.NumberFormat {
  const key = `${minFractionDigits}:${maxFractionDigits}`;
  let formatter = esCLNumberFormatCache.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat('es-CL', {
      minimumFractionDigits: minFractionDigits,
      maximumFractionDigits: maxFractionDigits,
    });
    esCLNumberFormatCache.set(key, formatter);
  }
  return formatter;
}

export function formatNumberEsCL(
  value: number | null | undefined,
  minFractionDigits = 2,
  maxFractionDigits = 10,
): string {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) {
    return '0,00';
  }
  const safeMax = Math.max(0, Math.min(20, Math.trunc(maxFractionDigits)));
  const safeMin = Math.min(Math.max(0, Math.trunc(minFractionDigits)), safeMax);
  // Reutiliza la instancia Intl.NumberFormat (salida idéntica a toLocaleString con menos costo de CPU)
  return getEsCLNumberFormatter(safeMin, safeMax).format(Number(value));
}

// Formateo en vivo con separador de miles "." y decimal "," respetando la cantidad configurada de decimales
export function formatNumberInputEsCL(raw: string, maxDecimals = 8): string {
  if (!raw) return '';
  if (maxDecimals <= 0) {
    const digitsOnly = raw.replace(/[^0-9]/g, '');
    return digitsOnly ? digitsOnly.replace(/\B(?=(\d{3})+(?!\d))/g, '.') : '';
  }

  // Ergonomía en teclado móvil: si no hay "," y termina en ".", tratar ese "." final como coma decimal
  const working = !raw.includes(',') && raw.endsWith('.') ? `${raw.slice(0, -1)},` : raw;
  const normalized = working.replace(/\./g, '').replace(/[^0-9,]/g, '');
  if (!normalized) return '';
  const hasComma = normalized.includes(',');
  const [intRaw = '', ...decParts] = normalized.split(',');
  // Conservar ceros a la izquierda mientras el usuario edita (ej: "200.000" -> borrar "2" -> "00.000") igual que en el legado
  const formattedInt = intRaw ? intRaw.replace(/\B(?=(\d{3})+(?!\d))/g, '.') : hasComma ? '0' : '';
  if (!hasComma) return formattedInt;
  const dec = decParts.join('').slice(0, Math.max(0, Math.trunc(maxDecimals)));
  return `${formattedInt},${dec}`;
}

export function formatAmountInputLive(raw: string): string {
  return formatNumberInputEsCL(raw, 2);
}

// Convierte un número real a cadena editable es-CL preservando sus decimales reales hasta maxDecimals
export function formatValueForEsCLInput(value: number | null | undefined, maxDecimals = 8): string {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) {
    return '';
  }
  const safeMax = Math.max(0, Math.min(12, Math.trunc(maxDecimals)));
  const fixed = Number(value).toFixed(safeMax);
  const trimmed = safeMax > 0 ? fixed.replace(/\.?0+$/, '') : fixed;
  const [intPart = '0', decPart] = trimmed.split('.');
  const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return decPart ? `${formattedInt},${decPart}` : formattedInt;
}

export function parseEsCLNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  let normalized = trimmed;
  if (normalized.includes(',')) {
    normalized = normalized.replace(/\./g, '').replace(',', '.');
  } else if (/^-?\d{1,3}(\.\d{3})+$/.test(normalized)) {
    normalized = normalized.replace(/\./g, '');
  }
  const num = Number(normalized);
  return Number.isFinite(num) ? num : null;
}

// Parseo unificado de montos positivos formateados (es-CL o decimal con punto)
export function parseEsCLAmount(raw: string): number {
  const num = parseEsCLNumber(raw);
  return num !== null && num > 0 ? num : 0;
}

export function formatNumberCommaRaw(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) {
    return '0';
  }
  return String(value).replace('.', ',');
}

export function formatDateTimeCL(timestamp: number | string | null | undefined): string {
  if (!timestamp) return '';
  const date = new Date(Number(timestamp));
  if (Number.isNaN(date.getTime())) return '';

  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();

  let hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;

  return `${day}/${month}/${year}, ${hours}:${minutes} ${ampm}`;
}

export function formatDateTimeSecondsCL(timestamp: number | string | null | undefined): string {
  if (!timestamp) return '';
  if (typeof timestamp === 'string' && /^\d{2}\/\d{2}\/\d{4}\s+\d{2}:\d{2}:\d{2}$/.test(timestamp.trim())) {
    return timestamp.trim();
  }
  const numeric = typeof timestamp === 'number' ? timestamp : Number(timestamp);
  const date = new Date(Number.isFinite(numeric) ? numeric : String(timestamp));
  if (Number.isNaN(date.getTime())) return '';

  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'America/Santiago',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  const parts = Object.fromEntries(formatter.formatToParts(date).map((p) => [p.type, p.value]));
  return `${parts.day}/${parts.month}/${parts.year} ${parts.hour}:${parts.minute}:${parts.second}`;
}

export function getChileDateKey(input: number | string | Date = new Date()): string {
  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (!trimmed) return '';
    const dmyMatch = /^(\d{2})\/(\d{2})\/(\d{4})\b/.exec(trimmed);
    if (dmyMatch) {
      return `${dmyMatch[3]}-${dmyMatch[2]}-${dmyMatch[1]}`;
    }
    const asNum = Number(trimmed);
    if (!Number.isFinite(asNum) || asNum <= 0) return '';
    input = asNum;
  }
  if (typeof input === 'number' && (!Number.isFinite(input) || input <= 0)) return '';
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return '';

  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Santiago',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const parts = Object.fromEntries(formatter.formatToParts(date).map((p) => [p.type, p.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function isSameChileDay(
  input: number | string | Date | null | undefined,
  referenceNow: Date = new Date(),
): boolean {
  if (input === null || input === undefined || input === '' || input === 0) return false;
  const targetKey = getChileDateKey(input);
  const todayKey = getChileDateKey(referenceNow);
  return Boolean(targetKey && todayKey && targetKey === todayKey);
}

/** Convierte una fecha `DD/MM/YYYY HH:mm:ss` en zona horaria `America/Santiago` (o timestamp) a epoch ms UTC. */
export function parseChileDateTimeSeconds(input: number | string | null | undefined): number | null {
  if (input === null || input === undefined || input === '' || input === 0) return null;
  if (typeof input === 'number') {
    return Number.isFinite(input) && input > 0 ? input : null;
  }
  const trimmed = input.trim();
  if (!trimmed) return null;

  const dmyHms = /^(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2}):(\d{2})$/.exec(trimmed);
  if (dmyHms) {
    const day = Number(dmyHms[1]);
    const month = Number(dmyHms[2]);
    const year = Number(dmyHms[3]);
    const hour = Number(dmyHms[4]);
    const minute = Number(dmyHms[5]);
    const second = Number(dmyHms[6]);
    const targetWallUtc = Date.UTC(year, month - 1, day, hour, minute, second);
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Santiago',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
    let guess = targetWallUtc;
    for (let i = 0; i < 2; i += 1) {
      const parts = Object.fromEntries(formatter.formatToParts(new Date(guess)).map((p) => [p.type, p.value]));
      const actualWallUtc = Date.UTC(
        Number(parts.year),
        Number(parts.month) - 1,
        Number(parts.day),
        Number(parts.hour),
        Number(parts.minute),
        Number(parts.second),
      );
      const delta = targetWallUtc - actualWallUtc;
      if (delta === 0) break;
      guess += delta;
    }
    return guess;
  }

  const numeric = Number(trimmed);
  if (Number.isFinite(numeric) && numeric > 0) return numeric;
  const parsed = Date.parse(trimmed);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export interface CalculatorSyncRouteInput {
  origin_code: CountryCode;
  dest_code: CountryCode;
  published_at?: number | null;
}

export interface CalculatorSyncStateResult {
  calcSyncedToday: boolean;
  all5IndividualAfterTodaySync: boolean;
  effectiveCalcSyncAt: number;
  individualCountrySyncAt: Partial<Record<CountryCode, number>>;
}

/**
 * Evalúa el estado diario de publicación a calculadora:
 * - El botón/badge global se considera sincronizado hoy si ya corrió "Publicar Matriz Completa" hoy
 *   o si los 5 países de calculadora fueron enviados individualmente hoy tras el Sync Binance del día.
 * - Opción A: registra un badge individual verde solo en países enviados individualmente después de la última publicación completa.
 */
export function evaluateCalculatorSyncState(params: {
  routes: CalculatorSyncRouteInput[];
  lastFullPublishedAt?: number | null;
  lastPublishedAt?: number | null;
  lastP2PSyncAt?: string | number | null;
  referenceNow?: Date;
}): CalculatorSyncStateResult {
  const referenceNow = params.referenceNow ?? new Date();
  const baseFullPublishedAt =
    (params.lastFullPublishedAt && params.lastFullPublishedAt > 0
      ? params.lastFullPublishedAt
      : params.lastPublishedAt) || 0;

  const fullPublishedToday = isSameChileDay(baseFullPublishedAt, referenceNow);
  const syncTs = parseChileDateTimeSeconds(params.lastP2PSyncAt) ?? 0;
  const syncDoneToday = isSameChileDay(params.lastP2PSyncAt, referenceNow);

  const countryPublishedAt: Partial<Record<CountryCode, number>> = {};
  for (const route of params.routes) {
    if (route.dest_code === 'ES') continue;
    const ts = Number(route.published_at) || 0;
    if (ts > (countryPublishedAt[route.origin_code] || 0)) {
      countryPublishedAt[route.origin_code] = ts;
    }
  }

  const all5IndividualAfterTodaySync =
    syncDoneToday &&
    syncTs > 0 &&
    CALCULATOR_ORIGINS.every((code) => {
      const ts = countryPublishedAt[code] || 0;
      return isSameChileDay(ts, referenceNow) && ts > baseFullPublishedAt && ts >= syncTs;
    });

  const all5CompletedAt = all5IndividualAfterTodaySync
    ? Math.max(...CALCULATOR_ORIGINS.map((code) => countryPublishedAt[code] || 0))
    : 0;

  const effectiveCalcSyncAt = Math.max(baseFullPublishedAt, all5CompletedAt);
  const calcSyncedToday = fullPublishedToday || all5IndividualAfterTodaySync;

  const individualCountrySyncAt: Partial<Record<CountryCode, number>> = {};
  if (!all5IndividualAfterTodaySync) {
    for (const code of CALCULATOR_ORIGINS) {
      const ts = countryPublishedAt[code] || 0;
      if (isSameChileDay(ts, referenceNow) && ts > baseFullPublishedAt && (!syncTs || ts >= syncTs)) {
        individualCountrySyncAt[code] = ts;
      }
    }
  }

  return {
    calcSyncedToday,
    all5IndividualAfterTodaySync,
    effectiveCalcSyncAt,
    individualCountrySyncAt,
  };
}

const FLYER_MONTHS = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];

export function getChileNowParts(now = new Date()): {
  title: 'TASA DEL DÍA' | 'ACTUALIZACIÓN';
  dateLabel: string;
} {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Santiago',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hour12: false,
  });
  const parts = Object.fromEntries(formatter.formatToParts(now).map((p) => [p.type, p.value]));
  const hour = Number(parts.hour);
  const monthIdx = Math.max(0, Math.min(11, Number(parts.month) - 1));
  return {
    title: hour >= 0 && hour <= 14 ? 'TASA DEL DÍA' : 'ACTUALIZACIÓN',
    dateLabel: `${parts.day}-${FLYER_MONTHS[monthIdx]}-${parts.year}`,
  };
}
