import { formatDateTimeCL } from '@wcambios/domain';
import type { ErrorDetailItem } from '@wcambios/ui';
import { ApiError } from '../services/adminApi.ts';

export interface SyncErrorState {
  title: string;
  message: string;
  status?: number;
  code?: string;
  timestamp: string;
  items: ErrorDetailItem[];
  rawText: string;
}

export function isPinRejectedError(err: unknown): boolean {
  return err instanceof ApiError && err.status === 403;
}

export function buildSyncErrorState(err: unknown, title: string): SyncErrorState {
  const apiErr = err instanceof ApiError ? err : null;
  const timestamp = formatDateTimeCL(apiErr?.timestamp ?? Date.now());
  const message =
    err instanceof Error ? err.message : typeof err === 'string' ? err : 'Error desconocido ejecutando sincronización';
  const status = apiErr?.status;
  const code = apiErr?.code;
  const items: ErrorDetailItem[] = (apiErr?.failures ?? []).map((f) => ({
    label: `${f.name} (${f.code}) · ${f.side}`,
    badge: `${f.found}/${f.required}`,
    detail: f.reason,
  }));

  const lines: string[] = [
    `[${title}]`,
    `Fecha/Hora (Chile): ${timestamp}`,
    ...(status !== undefined ? [`HTTP Status: ${status}`] : []),
    ...(code ? [`Código: ${code}`] : []),
    `Mensaje: ${message}`,
  ];

  if (items.length > 0) {
    lines.push('', 'Detalle por país / lado:');
    for (const item of items) {
      lines.push(`- ${item.label} [${item.badge ?? '-'}]: ${item.detail}`);
    }
  }

  return {
    title,
    message,
    status,
    code,
    timestamp,
    items,
    rawText: lines.join('\n'),
  };
}
