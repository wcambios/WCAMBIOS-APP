import { DEFAULT_BRAND_SPLASH_CONFIG, type AdCampaign, type BrandSplashConfig } from '@wcambios/domain';
import { setCachedBrandLogoVersion, setCachedBrandSplashConfig, useToast } from '@wcambios/ui';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { renderAndUploadAdminAds } from '../features/flyers/renderAdsPipeline.ts';
import { API_BASE, adminApi } from '../services/adminApi.ts';
import type {
  CountryRow,
  ExchangeRouteRow,
  ReferenceDollarRow,
  UnstableCronAlert,
  UnstableStatus,
} from '../types/admin.ts';

interface AdminDataContextValue {
  countries: CountryRow[];
  routes: ExchangeRouteRow[];
  referenceDollars: ReferenceDollarRow[];
  lastPublishedAt: number;
  lastFullPublishedAt: number;
  lastP2PSyncAt: string;
  lastFlyersAt: number;
  adsContextUpdatedAt: number;
  brandLogoUpdatedAt: number;
  brandSplash: BrandSplashConfig;
  adCampaigns: AdCampaign[];
  unstable: UnstableStatus;
  unstableAlert: UnstableCronAlert | null;
  loading: boolean;
  reloading: boolean;
  adsBackgroundSyncing: boolean;
  refreshState: (silentHeader?: boolean) => Promise<void>;
  runBackgroundAdsSync: (pin: string) => void;
  setUnstableAlert: (alert: UnstableCronAlert | null) => void;
  setRoutes: (routes: ExchangeRouteRow[]) => void;
  setCountries: (countries: CountryRow[]) => void;
  setReferenceDollars: (dollars: ReferenceDollarRow[]) => void;
  setLastFlyersAt: (ts: number) => void;
  setAdsContextUpdatedAt: (ts: number) => void;
  setBrandLogoUpdatedAt: (ts: number) => void;
  setBrandSplash: (cfg: BrandSplashConfig) => void;
  setAdCampaigns: (campaigns: AdCampaign[]) => void;
}

const AdminDataContext = createContext<AdminDataContextValue | null>(null);

export function AdminDataProvider({ children }: { children: ReactNode }) {
  const [countries, setCountries] = useState<CountryRow[]>([]);
  const [routes, setRoutes] = useState<ExchangeRouteRow[]>([]);
  const [referenceDollars, setReferenceDollars] = useState<ReferenceDollarRow[]>([]);
  const [lastPublishedAt, setLastPublishedAt] = useState(0);
  const [lastFullPublishedAt, setLastFullPublishedAt] = useState(0);
  const [lastP2PSyncAt, setLastP2PSyncAt] = useState('');
  const [lastFlyersAt, setLastFlyersAt] = useState(0);
  const [adsContextUpdatedAt, setAdsContextUpdatedAt] = useState(0);
  const [brandLogoUpdatedAt, setBrandLogoUpdatedAtState] = useState(0);
  const [brandSplash, setBrandSplashState] = useState<BrandSplashConfig>(DEFAULT_BRAND_SPLASH_CONFIG);
  const [adCampaigns, setAdCampaigns] = useState<AdCampaign[]>([]);
  const [unstable, setUnstable] = useState<UnstableStatus>({
    active: false,
    intervalMinutes: 15,
    lastRun: 0,
    activatedAt: 0,
    deactivatedAt: 0,
  });
  const [unstableAlert, setUnstableAlert] = useState<UnstableCronAlert | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloading, setReloading] = useState(false);
  const [adsBackgroundSyncing, setAdsBackgroundSyncing] = useState(false);
  const adsSyncInFlightRef = useRef(false);
  const { showToast } = useToast();

  const setBrandLogoUpdatedAt = useCallback((ts: number) => {
    setBrandLogoUpdatedAtState(ts);
    setCachedBrandLogoVersion(API_BASE, ts);
  }, []);

  const setBrandSplash = useCallback((cfg: BrandSplashConfig) => {
    setBrandSplashState(cfg);
    setCachedBrandSplashConfig(API_BASE, cfg);
  }, []);

  const refreshState = useCallback(
    async (silentHeader = false) => {
      if (silentHeader) setReloading(true);
      else setLoading(true);
      try {
        const data = await adminApi.getCalculatorState();
        setCountries(data.countries);
        setRoutes(data.routes);
        setReferenceDollars(data.referenceDollars);
        setLastPublishedAt(data.lastPublishedAt);
        setLastFullPublishedAt(data.lastFullPublishedAt ?? data.lastPublishedAt ?? 0);
        setLastP2PSyncAt(data.lastP2PSyncAt || '');
        setLastFlyersAt(data.lastFlyersAt || 0);
        setAdsContextUpdatedAt(
          data.adsContextUpdatedAt || Math.max(data.lastPublishedAt || 0, data.lastFlyersAt || 0),
        );
        setBrandLogoUpdatedAt(data.brandLogoUpdatedAt || 0);
        if (data.brandSplash) setBrandSplash(data.brandSplash);
        if (Array.isArray(data.adCampaigns)) setAdCampaigns(data.adCampaigns);
        setUnstable(data.unstable);
        setUnstableAlert(data.unstableAlert ?? null);
      } finally {
        if (silentHeader) setReloading(false);
        else setLoading(false);
      }
    },
    [setBrandLogoUpdatedAt, setBrandSplash],
  );

  const runBackgroundAdsSync = useCallback(
    (pin: string) => {
      if (adsSyncInFlightRef.current) return;
      adsSyncInFlightRef.current = true;
      setAdsBackgroundSyncing(true);
      void (async () => {
        try {
          const adsRes = await renderAndUploadAdminAds(pin);
          setAdCampaigns(adsRes.campaigns);
          setLastFlyersAt(adsRes.lastFlyersAt);
          setAdsContextUpdatedAt(adsRes.lastFlyersAt);
          await refreshState(true);
          showToast(
            `${adsRes.uploadedCount} publicidad${adsRes.uploadedCount === 1 ? '' : 'es'} PNG actualizada${adsRes.uploadedCount === 1 ? '' : 's'} en segundo plano`,
            'success',
          );
        } catch {
          await refreshState(true).catch(() => {});
          showToast('No se pudieron actualizar las publicidades en segundo plano', 'error');
        } finally {
          adsSyncInFlightRef.current = false;
          setAdsBackgroundSyncing(false);
        }
      })();
    },
    [refreshState, showToast],
  );

  useEffect(() => {
    void refreshState(false);
  }, [refreshState]);

  return (
    <AdminDataContext.Provider
      value={{
        countries,
        routes,
        referenceDollars,
        lastPublishedAt,
        lastFullPublishedAt,
        lastP2PSyncAt,
        lastFlyersAt,
        adsContextUpdatedAt,
        brandLogoUpdatedAt,
        brandSplash,
        adCampaigns,
        unstable,
        unstableAlert,
        loading,
        reloading,
        adsBackgroundSyncing,
        refreshState,
        runBackgroundAdsSync,
        setUnstableAlert,
        setRoutes,
        setCountries,
        setReferenceDollars,
        setLastFlyersAt,
        setAdsContextUpdatedAt,
        setBrandLogoUpdatedAt,
        setBrandSplash,
        setAdCampaigns,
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
