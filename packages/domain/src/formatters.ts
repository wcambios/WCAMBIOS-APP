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
  return Number(value).toLocaleString('es-CL', {
    minimumFractionDigits: safeMin,
    maximumFractionDigits: safeMax,
  });
}

// Formateo en vivo con separador de miles "." y decimal "," respetando la cantidad configurada de decimales
export function formatNumberInputEsCL(raw: string, maxDecimals = 8): string {
  if (!raw) return '';
  if (maxDecimals <= 0) {
    const digitsOnly = raw.replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, '');
    return digitsOnly ? digitsOnly.replace(/\B(?=(\d{3})+(?!\d))/g, '.') : '';
  }

  // Ergonomía en teclado móvil: si no hay "," y termina en ".", tratar ese "." final como coma decimal
  const working = !raw.includes(',') && raw.endsWith('.') ? `${raw.slice(0, -1)},` : raw;
  const normalized = working.replace(/\./g, '').replace(/[^0-9,]/g, '');
  if (!normalized) return '';
  const hasComma = normalized.includes(',');
  const [intRaw = '', ...decParts] = normalized.split(',');
  const cleanInt = intRaw.replace(/^0+(?=\d)/, '');
  const formattedInt = cleanInt ? cleanInt.replace(/\B(?=(\d{3})+(?!\d))/g, '.') : hasComma ? '0' : '';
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
