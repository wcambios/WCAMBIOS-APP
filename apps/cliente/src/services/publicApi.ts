import type { CountryCode, OperationMode, QuoteResult } from '@wcambios/domain';

const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

export interface PublicCountryMeta {
  code: CountryCode;
  name: string;
  currencyCode: string;
  currencyLabel: string;
}

export interface PublicRouteMeta {
  originCode: CountryCode;
  destCode: CountryCode;
  minAmountLabel: string;
  operations: Array<{ mode: OperationMode; label: string }>;
}

export interface PublicMetaResponse {
  publishedAt: number;
  veDollars?: {
    parallel: number;
    euro: number;
    official: number;
  };
  origins: PublicCountryMeta[];
  destinations: PublicCountryMeta[];
  availableRoutes: PublicRouteMeta[];
}

export interface PublicQuoteResponse {
  publishedAt: number;
  quote: QuoteResult;
}

export async function fetchPublicMeta(): Promise<PublicMetaResponse> {
  const res = await fetch(`${API_BASE}/api/public/meta`);
  if (!res.ok) {
    throw new Error('No se pudo cargar la configuración de países.');
  }
  return res.json();
}

export async function requestPublicQuote(payload: {
  originCode: CountryCode;
  destCode: CountryCode;
  mode: OperationMode;
  amount: number;
}): Promise<PublicQuoteResponse> {
  const res = await fetch(`${API_BASE}/api/public/quote`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as PublicQuoteResponse & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Error al calcular cotización.');
  }
  return data;
}
