import { BrandSplashConfigSchema, DEFAULT_BRAND_SPLASH_CONFIG, type BrandSplashConfig } from '@wcambios/domain';
import { useEffect, useState } from 'react';

const BRAND_LOGO_TS_KEY = 'wcambios_brand_logo_ts';
const BRAND_API_BASE_KEY = 'wcambios_brand_api_base';
const BRAND_SPLASH_CFG_KEY = 'wcambios_brand_splash_cfg';
const BRAND_EVENT = 'wcambios:brand-logo-changed';
const SPLASH_EVENT = 'wcambios:brand-splash-changed';
const OVERLAY_EVENT = 'wcambios:overlay-state-changed';

export const DEFAULT_LOGO_SRC = '/logo.png';

let activeOverlayCount = 0;
let activeSplash = false;

export function getCachedBrandLogoUrl(): string {
  if (typeof window === 'undefined') return DEFAULT_LOGO_SRC;
  try {
    const ts = Number(localStorage.getItem(BRAND_LOGO_TS_KEY) || '0');
    if (ts > 0) {
      const base = (localStorage.getItem(BRAND_API_BASE_KEY) || '').replace(/\/$/, '');
      return `${base}/api/public/brand/logo?v=${ts}`;
    }
  } catch {
    // ignorar
  }
  return DEFAULT_LOGO_SRC;
}

export function setCachedBrandLogoVersion(apiBase: string, updatedAt: number): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(BRAND_API_BASE_KEY, (apiBase || '').replace(/\/$/, ''));
    if (updatedAt > 0) {
      localStorage.setItem(BRAND_LOGO_TS_KEY, String(updatedAt));
    } else {
      localStorage.removeItem(BRAND_LOGO_TS_KEY);
    }
    window.dispatchEvent(new CustomEvent(BRAND_EVENT));
  } catch {
    // ignorar
  }
}

export function useBrandLogoUrl(overrideSrc?: string): { src: string; handleError: () => void } {
  const [cachedSrc, setCachedSrc] = useState<string>(() => getCachedBrandLogoUrl());
  const [failedSrc, setFailedSrc] = useState<string>('');

  useEffect(() => {
    const onChange = () => {
      setFailedSrc('');
      setCachedSrc(getCachedBrandLogoUrl());
    };
    window.addEventListener(BRAND_EVENT, onChange);
    return () => window.removeEventListener(BRAND_EVENT, onChange);
  }, []);

  const target = overrideSrc || cachedSrc || DEFAULT_LOGO_SRC;
  const src = failedSrc === target ? DEFAULT_LOGO_SRC : target;

  return {
    src,
    handleError: () => {
      if (target !== DEFAULT_LOGO_SRC) setFailedSrc(target);
    },
  };
}

export function registerOverlayMount(active: boolean): () => void {
  if (!active || typeof window === 'undefined') return () => {};
  activeOverlayCount += 1;
  window.dispatchEvent(new CustomEvent(OVERLAY_EVENT));
  return () => {
    activeOverlayCount = Math.max(0, activeOverlayCount - 1);
    window.dispatchEvent(new CustomEvent(OVERLAY_EVENT));
  };
}

export function setGlobalSplashActive(active: boolean): void {
  if (typeof window === 'undefined') return;
  if (activeSplash === active) return;
  activeSplash = active;
  window.dispatchEvent(new CustomEvent(OVERLAY_EVENT));
}

export function getCachedBrandSplashConfig(): { apiBase: string; config: BrandSplashConfig } {
  if (typeof window === 'undefined') {
    return { apiBase: '', config: DEFAULT_BRAND_SPLASH_CONFIG };
  }
  try {
    const base = (localStorage.getItem(BRAND_API_BASE_KEY) || '').replace(/\/$/, '');
    const raw = localStorage.getItem(BRAND_SPLASH_CFG_KEY);
    if (raw) {
      const parsed = BrandSplashConfigSchema.safeParse(JSON.parse(raw));
      if (parsed.success) {
        return { apiBase: base, config: parsed.data };
      }
      localStorage.removeItem(BRAND_SPLASH_CFG_KEY);
    }
    return { apiBase: base, config: DEFAULT_BRAND_SPLASH_CONFIG };
  } catch {
    return { apiBase: '', config: DEFAULT_BRAND_SPLASH_CONFIG };
  }
}

export function setCachedBrandSplashConfig(apiBase: string, config?: BrandSplashConfig): void {
  if (typeof window === 'undefined' || !config) return;
  try {
    localStorage.setItem(BRAND_API_BASE_KEY, (apiBase || '').replace(/\/$/, ''));
    localStorage.setItem(BRAND_SPLASH_CFG_KEY, JSON.stringify(config));
    window.dispatchEvent(new CustomEvent(SPLASH_EVENT));
  } catch {
    // ignorar
  }
}

export function resolveSplashRenderUrls(apiBase: string, config: BrandSplashConfig) {
  const cleanBase = (apiBase || '').replace(/\/$/, '');
  const mobileRenderUrl =
    config.mobileRenderUpdatedAt > 0
      ? `${cleanBase}/api/public/brand/splash/mobile-render?v=${config.mobileRenderUpdatedAt}`
      : config.desktopRenderUpdatedAt > 0
        ? `${cleanBase}/api/public/brand/splash/desktop-render?v=${config.desktopRenderUpdatedAt}`
        : '';
  const desktopRenderUrl =
    config.desktopRenderUpdatedAt > 0
      ? `${cleanBase}/api/public/brand/splash/desktop-render?v=${config.desktopRenderUpdatedAt}`
      : config.mobileRenderUpdatedAt > 0
        ? `${cleanBase}/api/public/brand/splash/mobile-render?v=${config.mobileRenderUpdatedAt}`
        : '';
  return { mobileRenderUrl, desktopRenderUrl };
}

export function resolveSplashLayerUrl(apiBase: string, assetKey: string, updatedAt = 0): string {
  if (!assetKey) return '';
  const cleanBase = (apiBase || '').replace(/\/$/, '');
  return `${cleanBase}/api/public/brand/splash/${assetKey}${updatedAt > 0 ? `?v=${updatedAt}` : ''}`;
}

export function resolveAdAssetUrl(apiBase: string, assetKey: string, updatedAt = 0): string {
  if (!assetKey) return '';
  if (assetKey.startsWith('/')) return assetKey;
  const cleanBase = (apiBase || '').replace(/\/$/, '');
  return `${cleanBase}/api/public/ads/asset/${assetKey}${updatedAt > 0 ? `?v=${updatedAt}` : ''}`;
}

export function resolveAdRenderUrl(apiBase: string, campaignId: string, renderUpdatedAt = 0): string {
  if (!campaignId || renderUpdatedAt <= 0) return '';
  const cleanBase = (apiBase || '').replace(/\/$/, '');
  return `${cleanBase}/api/public/ads/render/${encodeURIComponent(campaignId)}?v=${renderUpdatedAt}`;
}

export function useBrandSplashState(): { apiBase: string; config: BrandSplashConfig } {
  const [state, setState] = useState(() => getCachedBrandSplashConfig());

  useEffect(() => {
    const sync = () => setState(getCachedBrandSplashConfig());
    window.addEventListener(SPLASH_EVENT, sync);
    window.addEventListener(BRAND_EVENT, sync);
    return () => {
      window.removeEventListener(SPLASH_EVENT, sync);
      window.removeEventListener(BRAND_EVENT, sync);
    };
  }, []);

  return state;
}

export function useOverlayStatus(): { anyOverlayActive: boolean; splashActive: boolean } {
  const [state, setState] = useState(() => ({
    anyOverlayActive: activeOverlayCount > 0,
    splashActive: activeSplash,
  }));

  useEffect(() => {
    const sync = () => {
      setState({
        anyOverlayActive: activeOverlayCount > 0,
        splashActive: activeSplash,
      });
    };
    sync();
    window.addEventListener(OVERLAY_EVENT, sync);
    return () => window.removeEventListener(OVERLAY_EVENT, sync);
  }, []);

  return state;
}
