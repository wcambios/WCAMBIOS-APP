import type {
  AccountSaveInput,
  AdCampaign,
  BrandSplashConfig,
  BrandSplashLayoutUpdate,
  CalcMode,
  CountryCode,
  MatrixUpdatePayload,
  UsdtPriceRow,
} from '@wcambios/domain';
import type {
  BinanceDetailSource,
  BinanceRunDetailSnapshot,
  CountryRow,
  ExchangeRouteRow,
  FlyersPayloadData,
  P2PHistoryBatchInfo,
  P2PHistoryRow,
  P2PSyncFailure,
  PartialCountryInfo,
  ReferenceDollarRow,
  SavedAccountRow,
  SettingsPayload,
  UnstableCronAlert,
  UnstableStatus,
} from '../types/admin.ts';

export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly failures?: P2PSyncFailure[];
  readonly timestamp: number;

  constructor(
    message: string,
    opts: { status: number; code?: string; failures?: P2PSyncFailure[]; timestamp?: number },
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = opts.status;
    this.code = opts.code;
    this.failures = opts.failures;
    this.timestamp = opts.timestamp ?? Date.now();
  }
}

export interface DollarRefreshWarning {
  countryCode: string;
  source: string;
  status?: number;
  detail: string;
  fallbackApplied: string;
}

export const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
const TOKEN_KEY = 'wcambios_admin_jwt';

export function getStoredToken(): string {
  try {
    return localStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setStoredToken(token: string) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore
  }
}

async function apiJson<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const isDefaultGet = (!options.method || options.method.toUpperCase() === 'GET') && !options.signal;
  const controller = isDefaultGet ? new AbortController() : null;
  const timer = controller ? globalThis.setTimeout(() => controller.abort(), 15_000) : null;

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...options,
      signal: options.signal ?? controller?.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(options.headers || {}),
      },
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiError('Tiempo de espera agotado al conectar con el servidor.', { status: 408, code: 'TIMEOUT' });
    }
    throw err;
  } finally {
    if (timer !== null) globalThis.clearTimeout(timer);
  }
  const data = (await res.json().catch(() => ({}))) as T & {
    error?: string;
    code?: string;
    failures?: P2PSyncFailure[];
  };
  if (!res.ok) {
    if (res.status === 401 && path !== '/api/auth/login') {
      setStoredToken('');
      window.dispatchEvent(new CustomEvent('wcambios:unauthorized'));
    }
    throw new ApiError(data.error || `Error HTTP ${res.status}`, {
      status: res.status,
      code: data.code,
      failures: Array.isArray(data.failures) ? data.failures : undefined,
    });
  }
  return data;
}

export const adminApi = {
  login: (masterKey: string) =>
    apiJson<{ ok: boolean; token: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ masterKey }),
    }),
  verifySession: () => apiJson<{ ok: boolean; role: string }>('/api/auth/verify'),
  verifyPin: (pin: string, originCode?: CountryCode) =>
    apiJson<{ ok: boolean }>('/api/auth/verify-pin', {
      method: 'POST',
      body: JSON.stringify({ pin, originCode }),
    }),

  getCalculatorState: () =>
    apiJson<{
      countries: CountryRow[];
      routes: ExchangeRouteRow[];
      referenceDollars: ReferenceDollarRow[];
      lastPublishedAt: number;
      lastFullPublishedAt?: number;
      lastP2PSyncAt: string;
      lastFlyersAt: number;
      adsContextUpdatedAt?: number;
      brandLogoUpdatedAt?: number;
      brandSplash?: BrandSplashConfig;
      adCampaigns?: AdCampaign[];
      unstable: UnstableStatus;
      unstableAlert?: UnstableCronAlert | null;
    }>('/api/admin/calculator-state'),

  updateMatrix: (originCode: CountryCode, payload: MatrixUpdatePayload) =>
    apiJson<{ ok: boolean; published: boolean; publishedAt: number | null; routes: ExchangeRouteRow[] }>(
      `/api/admin/updater/matrix/${originCode}`,
      { method: 'PUT', body: JSON.stringify(payload) },
    ),
  updateRouteCalcMode: (routeId: string, calcMode: CalcMode) =>
    apiJson<{ ok: boolean; route: ExchangeRouteRow | null; routes: ExchangeRouteRow[] }>(
      `/api/admin/updater/routes/${encodeURIComponent(routeId)}/calc-mode`,
      { method: 'PATCH', body: JSON.stringify({ calcMode }) },
    ),
  publishAll: (pin: string) =>
    apiJson<{ ok: boolean; publishedAt: number; routes: ExchangeRouteRow[] }>('/api/admin/updater/publish', {
      method: 'POST',
      body: JSON.stringify({ pin }),
    }),
  clearManualRates: (pin: string) =>
    apiJson<{ ok: boolean; routes: ExchangeRouteRow[] }>('/api/admin/updater/clear-manual', {
      method: 'POST',
      body: JSON.stringify({ pin }),
    }),

  getBinanceHistory: (
    params?: { batchId?: string; date?: string; startDate?: string; endDate?: string; mode?: 'cards' | 'table' } | string,
  ) => {
    const query = new URLSearchParams();
    if (typeof params === 'string') {
      if (params) query.set('batchId', params);
    } else if (params) {
      if (params.batchId) query.set('batchId', params.batchId);
      if (params.date) query.set('date', params.date);
      if (params.startDate) query.set('startDate', params.startDate);
      if (params.endDate) query.set('endDate', params.endDate);
      if (params.mode) query.set('mode', params.mode);
    }
    const qs = query.toString();
    return apiJson<{
      history: P2PHistoryRow[];
      batches: P2PHistoryBatchInfo[];
      availableDates: string[];
      countries: CountryRow[];
      lastSyncAt: string;
    }>(qs ? `/api/admin/binance/history?${qs}` : '/api/admin/binance/history');
  },
  getBinanceDetail: (source: BinanceDetailSource) =>
    apiJson<{ source: BinanceDetailSource; detail: BinanceRunDetailSnapshot | null }>(
      `/api/admin/binance/detail?source=${source}`,
    ),
  syncBinance: (pin: string) =>
    apiJson<{
      ok: boolean;
      syncResult: {
        batchId: string;
        updatedCountries: number;
        partialCountries: PartialCountryInfo[];
        failures: P2PSyncFailure[];
      };
      detail: BinanceRunDetailSnapshot;
      history: P2PHistoryRow[];
      countries: CountryRow[];
      routes: ExchangeRouteRow[];
    }>('/api/admin/binance/sync', { method: 'POST', body: JSON.stringify({ pin }) }),
  resolvePartialSync: (pin: string, decisions: Array<{ code: CountryCode; action: 'accept' | 'keep_previous' }>) =>
    apiJson<{
      ok: boolean;
      appliedCountries: number;
      detail: BinanceRunDetailSnapshot | null;
      history: P2PHistoryRow[];
      countries: CountryRow[];
      routes: ExchangeRouteRow[];
    }>('/api/admin/binance/sync/resolve-partial', {
      method: 'POST',
      body: JSON.stringify({ pin, decisions }),
    }),
  ackUnstableAlert: (alertId: string) =>
    apiJson<{ ok: boolean; alertId: string }>('/api/admin/binance/unstable/alert-ack', {
      method: 'POST',
      body: JSON.stringify({ alertId }),
    }),
  updateUsdtRows: (rows: UsdtPriceRow[]) =>
    apiJson<{ ok: boolean; countries: CountryRow[]; routes: ExchangeRouteRow[] }>('/api/admin/binance/usdt', {
      method: 'PUT',
      body: JSON.stringify({ rows }),
    }),
  activateUnstable: (pin: string, intervalMinutes: 5 | 10 | 15 | 30) =>
    apiJson<{ ok: boolean; active: boolean; intervalMinutes: number; publishedAt: number; activatedAt: number }>(
      '/api/admin/binance/unstable/activate',
      { method: 'POST', body: JSON.stringify({ pin, intervalMinutes }) },
    ),
  deactivateUnstable: (pin: string) =>
    apiJson<{ ok: boolean; active: boolean; deactivatedAt: number }>('/api/admin/binance/unstable/deactivate', {
      method: 'POST',
      body: JSON.stringify({ pin }),
    }),

  getFlyersData: () => apiJson<FlyersPayloadData>('/api/admin/flyers/data'),
  uploadFlyerPng: async (slug: string, blob: Blob, pin: string) => {
    const token = getStoredToken();
    const res = await fetch(`${API_BASE}/api/admin/flyers/${slug}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'image/png',
        'X-WCAMBIOS-PIN': pin,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: blob,
    });
    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(errData.error || `Error subiendo flyer ${slug}`);
    }
    return res.json();
  },

  getAccounts: () => apiJson<{ accounts: SavedAccountRow[] }>('/api/admin/accounts'),
  saveAccount: (payload: AccountSaveInput) =>
    apiJson<{ ok: boolean; id: string; accounts: SavedAccountRow[] }>('/api/admin/accounts', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteAccount: (id: string) =>
    apiJson<{ ok: boolean; accounts: SavedAccountRow[] }>(`/api/admin/accounts/${id}`, { method: 'DELETE' }),
  deleteAllAccounts: (pin: string) =>
    apiJson<{ ok: boolean; accounts: SavedAccountRow[] }>('/api/admin/accounts', {
      method: 'DELETE',
      body: JSON.stringify({ pin }),
    }),

  getSettings: () => apiJson<SettingsPayload>('/api/admin/settings'),
  refreshDollars: () =>
    apiJson<{ ok: boolean; referenceDollars: ReferenceDollarRow[]; warnings?: DollarRefreshWarning[] }>(
      '/api/admin/settings/dollars/refresh',
      {
        method: 'POST',
      },
    ),
  updateDollar: (payload: {
    countryCode: CountryCode;
    parallelRate: number;
    officialRate: number;
    euroRate?: number;
    manualOverride: boolean;
  }) =>
    apiJson<{ ok: boolean; referenceDollars: ReferenceDollarRow[] }>('/api/admin/settings/dollars', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  updateRecharges: (plans: SettingsPayload['mobileRecharges']) =>
    apiJson<{ ok: boolean; mobileRecharges: SettingsPayload['mobileRecharges'] }>('/api/admin/settings/recharges', {
      method: 'PUT',
      body: JSON.stringify({ plans }),
    }),
  updateP2PFilters: (
    filters: Array<{
      code: CountryCode;
      minSendAmount: number;
      p2pPages: number;
      p2pPayTypes: string;
      p2pDecimals: number;
      p2pSigma: number;
    }>,
  ) =>
    apiJson<{ ok: boolean; countries: CountryRow[]; routes: ExchangeRouteRow[] }>('/api/admin/settings/p2p-filters', {
      method: 'PUT',
      body: JSON.stringify({ filters }),
    }),
  updateFlyerNotes: (originCode: CountryCode, noteBox1: string, noteBox2: string) =>
    apiJson<{ ok: boolean }>(`/api/admin/settings/flyer-notes/${originCode}`, {
      method: 'PUT',
      body: JSON.stringify({ noteBox1, noteBox2 }),
    }),
  uploadBrandLogo: async (blob: Blob, pin: string): Promise<{ ok: boolean; brandLogoUpdatedAt: number }> => {
    const token = getStoredToken();
    const res = await fetch(`${API_BASE}/api/admin/settings/brand/logo`, {
      method: 'PUT',
      headers: {
        'Content-Type': blob.type || 'image/webp',
        'X-WCAMBIOS-PIN': pin,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: blob,
    });
    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(errData.error || 'Error guardando logo en KV');
    }
    return res.json();
  },
  resetBrandLogo: (pin: string) =>
    apiJson<{ ok: boolean; brandLogoUpdatedAt: number }>('/api/admin/settings/brand/logo', {
      method: 'DELETE',
      headers: { 'X-WCAMBIOS-PIN': pin },
    }),
  uploadSplashAsset: async (
    slot: string,
    blob: Blob,
    pin: string,
  ): Promise<{ ok: boolean; slot: string; updatedAt: number }> => {
    const token = getStoredToken();
    const res = await fetch(`${API_BASE}/api/admin/settings/brand/splash-asset/${encodeURIComponent(slot)}`, {
      method: 'PUT',
      headers: {
        'Content-Type': blob.type || 'image/webp',
        'X-WCAMBIOS-PIN': pin,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: blob,
    });
    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(errData.error || 'Error subiendo imagen de splash');
    }
    return res.json();
  },
  saveSplashConfig: (payload: BrandSplashLayoutUpdate, pin: string) =>
    apiJson<{ ok: boolean; brandSplash: BrandSplashConfig }>('/api/admin/settings/brand/splash-config', {
      method: 'PUT',
      headers: { 'X-WCAMBIOS-PIN': pin },
      body: JSON.stringify(payload),
    }),
  resetSplashConfig: (pin: string) =>
    apiJson<{ ok: boolean; brandSplash: BrandSplashConfig }>('/api/admin/settings/brand/splash', {
      method: 'DELETE',
      headers: { 'X-WCAMBIOS-PIN': pin },
    }),

  getAdCampaigns: () => apiJson<{ campaigns: AdCampaign[] }>('/api/admin/ads'),
  uploadAdAsset: async (
    assetKey: string,
    blob: Blob,
    pin: string,
  ): Promise<{ ok: boolean; assetKey: string; updatedAt: number }> => {
    const token = getStoredToken();
    const res = await fetch(`${API_BASE}/api/admin/ads/asset/${encodeURIComponent(assetKey)}`, {
      method: 'PUT',
      headers: {
        'Content-Type': blob.type || 'image/webp',
        'X-WCAMBIOS-PIN': pin,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: blob,
    });
    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(errData.error || 'Error subiendo imagen de publicidad');
    }
    return res.json();
  },
  saveAdCampaign: (campaign: AdCampaign, pin: string) =>
    apiJson<{ ok: boolean; campaigns: AdCampaign[] }>(`/api/admin/ads/${encodeURIComponent(campaign.id)}`, {
      method: 'PUT',
      headers: { 'X-WCAMBIOS-PIN': pin },
      body: JSON.stringify(campaign),
    }),
  toggleAdVisibility: (id: string, patch: { showAdmin?: boolean; showClient?: boolean }) =>
    apiJson<{ ok: boolean; campaigns: AdCampaign[] }>(`/api/admin/ads/${encodeURIComponent(id)}/visibility`, {
      method: 'PUT',
      body: JSON.stringify(patch),
    }),
  reorderAdCampaigns: (orderedIds: string[]) =>
    apiJson<{ ok: boolean; campaigns: AdCampaign[] }>('/api/admin/ads/reorder', {
      method: 'PUT',
      body: JSON.stringify({ orderedIds }),
    }),
  duplicateAdCampaign: (id: string) =>
    apiJson<{ ok: boolean; campaigns: AdCampaign[]; duplicatedId?: string }>(
      `/api/admin/ads/${encodeURIComponent(id)}/duplicate`,
      { method: 'POST' },
    ),
  deleteAdCampaign: (id: string, pin: string) =>
    apiJson<{ ok: boolean; campaigns: AdCampaign[] }>(`/api/admin/ads/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { 'X-WCAMBIOS-PIN': pin },
    }),
  restoreDefaultAds: (pin: string) =>
    apiJson<{ ok: boolean; campaigns: AdCampaign[] }>('/api/admin/ads/restore-defaults', {
      method: 'POST',
      headers: { 'X-WCAMBIOS-PIN': pin },
    }),
  uploadAdRenderBinaryOnly: async (
    id: string,
    blob: Blob,
    pin: string,
  ): Promise<{ ok: boolean; id: string; renderUpdatedAt: number; renderSizeBytes: number }> => {
    const token = getStoredToken();
    const res = await fetch(`${API_BASE}/api/admin/ads/${encodeURIComponent(id)}/render?skipFinalize=1`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'image/png',
        'X-WCAMBIOS-PIN': pin,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: blob,
    });
    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(errData.error || 'Error subiendo PNG de publicidad');
    }
    return res.json();
  },
  finalizeAdRenders: (
    items: Array<{ id: string; renderUpdatedAt: number; renderSizeBytes: number }>,
    pin: string,
  ) =>
    apiJson<{ ok: boolean; campaigns: AdCampaign[]; lastFlyersAt: number }>('/api/admin/ads/renders/finalize', {
      method: 'POST',
      headers: { 'X-WCAMBIOS-PIN': pin },
      body: JSON.stringify({ items }),
    }),
  uploadAdRender: async (
    id: string,
    blob: Blob,
    pin: string,
  ): Promise<{ ok: boolean; campaigns: AdCampaign[]; lastFlyersAt?: number }> => {
    const token = getStoredToken();
    const res = await fetch(`${API_BASE}/api/admin/ads/${encodeURIComponent(id)}/render`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'image/png',
        'X-WCAMBIOS-PIN': pin,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: blob,
    });
    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(errData.error || 'Error guardando PNG de publicidad');
    }
    return res.json();
  },
};
