import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { adminApi } from '../services/adminApi.ts';
import type { CountryRow, ExchangeRouteRow, ReferenceDollarRow } from '../types/admin.ts';

interface AdminDataContextValue {
  countries: CountryRow[];
  routes: ExchangeRouteRow[];
  referenceDollars: ReferenceDollarRow[];
  lastPublishedAt: number;
  unstable: { active: boolean; intervalMinutes: number; lastRun: number };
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
  const [unstable, setUnstable] = useState({ active: false, intervalMinutes: 15, lastRun: 0 });
  const [loading, setLoading] = useState(true);

  const refreshState = useCallback(async () => {
    setLoading(true);
    try {
      const data = await adminApi.getCalculatorState();
      setCountries(data.countries);
      setRoutes(data.routes);
      setReferenceDollars(data.referenceDollars);
      setLastPublishedAt(data.lastPublishedAt);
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
