import type {
  AdCampaign,
  BrandSplashConfig,
  CountryCode,
  DynamicAdsContext,
  OperationMode,
  QuoteResult,
} from '@wcambios/domain';
import type { DailyReferenceDollarItem } from '@wcambios/ui';

export const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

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
  brandLogoUpdatedAt?: number;
  brandSplash?: BrandSplashConfig;
  publicAdsCount?: number;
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

async function fetchWithTimeout(input: RequestInfo | URL, init: RequestInit = {}, timeoutMs = 12_000): Promise<Response> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Tiempo de espera agotado al conectar con el servidor.');
    }
    throw err;
  } finally {
    globalThis.clearTimeout(timer);
  }
}

export async function fetchPublicMeta(): Promise<PublicMetaResponse> {
  const res = await fetchWithTimeout(`${API_BASE}/api/public/meta`);
  if (!res.ok) {
    throw new Error('No se pudo cargar la configuración de países.');
  }
  return res.json();
}

export interface PublicAdsResponse {
  publishedAt: number;
  campaigns: AdCampaign[];
  dynamicContext: DynamicAdsContext;
}

export interface PublicDailyRatesResponse {
  publishedAt: number;
  referenceDollars: DailyReferenceDollarItem[];
  routes: Array<{
    originCode: CountryCode;
    destCode: CountryCode;
    rate: number;
    decimals: number;
    minAmountLabel: string;
    rateUnitLabel: string;
  }>;
}

export async function fetchPublicAds(): Promise<PublicAdsResponse> {
  const res = await fetchWithTimeout(`${API_BASE}/api/public/ads`);
  if (!res.ok) {
    throw new Error('No se pudieron cargar las publicidades vigentes.');
  }
  return res.json();
}

export async function fetchPublicDailyRates(): Promise<PublicDailyRatesResponse> {
  const res = await fetchWithTimeout(`${API_BASE}/api/public/daily-rates`);
  if (!res.ok) {
    throw new Error('No se pudieron cargar las tasas del día.');
  }
  return res.json();
}

export async function requestPublicQuote(payload: {
  originCode: CountryCode;
  destCode: CountryCode;
  mode: OperationMode;
  amount: number;
}): Promise<PublicQuoteResponse> {
  const res = await fetchWithTimeout(`${API_BASE}/api/public/quote`, {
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
