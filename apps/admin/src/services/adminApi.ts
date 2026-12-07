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
  P2PHistoryRow,
  ReferenceDollarRow,
  SavedAccountRow,
  SettingsPayload,
} from '../types/admin.ts';

export const API_BASE = (import.meta.env.VITE_API_URL || 'http://127.0.0.1:8787').replace(/\/$/, '');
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
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    if (res.status === 401 && path !== '/api/auth/login') {
      setStoredToken('');
      window.dispatchEvent(new CustomEvent('wcambios:unauthorized'));
    }
    throw new Error(data.error || `Error HTTP ${res.status}`);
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
      unstable: { active: boolean; intervalMinutes: number; lastRun: number };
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

  getBinanceHistory: () =>
    apiJson<{ history: P2PHistoryRow[]; countries: CountryRow[]; lastSyncAt: string }>('/api/admin/binance/history'),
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
    apiJson<{ ok: boolean; active: boolean; intervalMinutes: number; publishedAt: number }>(
      '/api/admin/binance/unstable/activate',
      { method: 'POST', body: JSON.stringify({ pin, intervalMinutes }) },
    ),
  deactivateUnstable: () =>
    apiJson<{ ok: boolean; active: boolean }>('/api/admin/binance/unstable/deactivate', { method: 'POST' }),

  getFlyersData: () => apiJson<FlyersPayloadData>('/api/admin/flyers/data'),
  uploadFlyerPng: async (slug: string, blob: Blob) => {
    const token = getStoredToken();
    const res = await fetch(`${API_BASE}/api/admin/flyers/${slug}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'image/png',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: blob,
    });
    if (!res.ok) throw new Error(`Error subiendo flyer ${slug}`);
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

  getSettings: () => apiJson<SettingsPayload>('/api/admin/settings'),
  refreshDollars: () =>
    apiJson<{ ok: boolean; referenceDollars: ReferenceDollarRow[] }>('/api/admin/settings/dollars/refresh', {
      method: 'POST',
    }),
  updateDollar: (payload: {
    countryCode: CountryCode;
    parallelRate: number;
    officialRate: number;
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
    filters: Array<{ code: CountryCode; p2pPages: number; p2pPayTypes: string; p2pDecimals: number; p2pSigma: number }>,
  ) =>
    apiJson<{ ok: boolean; countries: CountryRow[] }>('/api/admin/settings/p2p-filters', {
      method: 'PUT',
      body: JSON.stringify({ filters }),
    }),
  updateFlyerNotes: (originCode: CountryCode, noteBox1: string, noteBox2: string) =>
    apiJson<{ ok: boolean }>(`/api/admin/settings/flyer-notes/${originCode}`, {
      method: 'PUT',
      body: JSON.stringify({ noteBox1, noteBox2 }),
    }),
};
