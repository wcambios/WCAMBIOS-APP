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
  return Number(value).toLocaleString('es-CL', {
    minimumFractionDigits: minFractionDigits,
    maximumFractionDigits: maxFractionDigits,
  });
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
