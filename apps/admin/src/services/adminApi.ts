import type {
  AccountSaveInput,
  CountryCode,
  MatrixUpdatePayload,
  UsdtPriceRow,
} from '@wcambios/domain';
import type {
  CountryRow,
  ExchangeRouteRow,
  FlyersPayloadData,
  P2PHistoryBatchInfo,
  P2PHistoryRow,
  P2PSyncFailure,
  ReferenceDollarRow,
  SavedAccountRow,
  SettingsPayload,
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
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  });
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
      lastP2PSyncAt: string;
      lastFlyersAt: number;
      unstable: UnstableStatus;
    }>('/api/admin/calculator-state'),

  updateMatrix: (originCode: CountryCode, payload: MatrixUpdatePayload) =>
    apiJson<{ ok: boolean; published: boolean; publishedAt: number | null; routes: ExchangeRouteRow[] }>(
      `/api/admin/updater/matrix/${originCode}`,
      { method: 'PUT', body: JSON.stringify(payload) },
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

  getBinanceHistory: (params?: { batchId?: string; date?: string } | string) => {
    const query = new URLSearchParams();
    if (typeof params === 'string') {
      if (params) query.set('batchId', params);
    } else if (params) {
      if (params.batchId) query.set('batchId', params.batchId);
      if (params.date) query.set('date', params.date);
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
  syncBinance: (pin: string) =>
    apiJson<{ ok: boolean; history: P2PHistoryRow[]; countries: CountryRow[]; routes: ExchangeRouteRow[] }>(
      '/api/admin/binance/sync',
      { method: 'POST', body: JSON.stringify({ pin }) },
    ),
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
    apiJson<{ ok: boolean; referenceDollars: ReferenceDollarRow[] }>('/api/admin/settings/dollars/refresh', {
      method: 'POST',
    }),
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
};
