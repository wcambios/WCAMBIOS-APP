import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { adminApi } from '../services/adminApi.ts';
import type { CountryRow, ExchangeRouteRow, ReferenceDollarRow, UnstableStatus } from '../types/admin.ts';

interface AdminDataContextValue {
  countries: CountryRow[];
  routes: ExchangeRouteRow[];
  referenceDollars: ReferenceDollarRow[];
  lastPublishedAt: number;
  lastP2PSyncAt: string;
  lastFlyersAt: number;
  unstable: UnstableStatus;
  loading: boolean;
  refreshState: () => Promise<void>;
  setRoutes: (routes: ExchangeRouteRow[]) => void;
  setCountries: (countries: CountryRow[]) => void;
  setReferenceDollars: (dollars: ReferenceDollarRow[]) => void;
}

const AdminDataContext = createContext<AdminDataContextValue | null>(null);

export function AdminDataProvider({ children }: { children: ReactNode }) {
  const [countries, setCountries] = useState<CountryRow[]>([]);
  const [routes, setRoutes] = useState<ExchangeRouteRow[]>([]);
  const [referenceDollars, setReferenceDollars] = useState<ReferenceDollarRow[]>([]);
  const [lastPublishedAt, setLastPublishedAt] = useState(0);
  const [lastP2PSyncAt, setLastP2PSyncAt] = useState('');
  const [lastFlyersAt, setLastFlyersAt] = useState(0);
  const [unstable, setUnstable] = useState<UnstableStatus>({
    active: false,
    intervalMinutes: 15,
    lastRun: 0,
    activatedAt: 0,
    deactivatedAt: 0,
  });
  const [loading, setLoading] = useState(true);

  const refreshState = useCallback(async () => {
    setLoading(true);
    try {
      const data = await adminApi.getCalculatorState();
      setCountries(data.countries);
      setRoutes(data.routes);
      setReferenceDollars(data.referenceDollars);
      setLastPublishedAt(data.lastPublishedAt);
      setLastP2PSyncAt(data.lastP2PSyncAt || '');
      setLastFlyersAt(data.lastFlyersAt || 0);
      setUnstable(data.unstable);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshState();
  }, [refreshState]);

  return (
    <AdminDataContext.Provider
      value={{
        countries,
        routes,
        referenceDollars,
        lastPublishedAt,
        lastP2PSyncAt,
        lastFlyersAt,
        unstable,
        loading,
        refreshState,
        setRoutes,
        setCountries,
        setReferenceDollars,
      }}
    >
      {children}
    </AdminDataContext.Provider>
  );
}

export function useAdminData(): AdminDataContextValue {
  const ctx = useContext(AdminDataContext);
  if (!ctx) throw new Error('useAdminData must be used inside AdminDataProvider');
  return ctx;
}
