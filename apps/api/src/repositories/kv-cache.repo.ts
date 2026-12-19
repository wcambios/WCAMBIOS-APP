import {
  BrandSplashConfigSchema,
  DEFAULT_BRAND_SPLASH_CONFIG,
  type BrandSplashConfig,
} from '@wcambios/domain';
import type { PublicRatesSnapshot } from '../types.ts';

const SNAPSHOT_KEY = 'PUBLIC_RATES_SNAPSHOT';
const FLYER_META_KEY = 'FLYERS_METADATA';
const BRAND_META_KEY = 'BRAND_LOGO_META';
const BRAND_BIN_KEY = 'BRAND_LOGO_BIN';
const SPLASH_CONFIG_KEY = 'BRAND_SPLASH_CONFIG';
const SPLASH_TYPES_KEY = 'BRAND_SPLASH_ASSET_TYPES';
const LEGACY_SPLASH_SLOTS = ['mobile-bg', 'desktop-bg', 'logo'] as const;

export function isValidSplashAssetSlot(slot: string): boolean {
  return (
    slot === 'mobile-render' ||
    slot === 'desktop-render' ||
    /^layer-[a-zA-Z0-9_-]{3,48}$/.test(slot)
  );
}

export interface BrandLogoMeta {
  logoUpdatedAt: number;
  contentType: 'image/webp' | 'image/png';
  sizeBytes: number;
}

export interface FlyerStoredMeta {
  slug: string;
  title: string;
  sizeBytes: number;
  updatedAt: number;
}

export async function getPublicSnapshot(kv: KVNamespace): Promise<PublicRatesSnapshot | null> {
  return kv.get<PublicRatesSnapshot>(SNAPSHOT_KEY, 'json');
}

export async function putPublicSnapshot(kv: KVNamespace, snapshot: PublicRatesSnapshot): Promise<void> {
  await kv.put(SNAPSHOT_KEY, JSON.stringify(snapshot));
}

export async function getFlyersMetadata(kv: KVNamespace): Promise<Record<string, FlyerStoredMeta>> {
  return (await kv.get<Record<string, FlyerStoredMeta>>(FLYER_META_KEY, 'json')) || {};
}

export async function putFlyerBinary(
  kv: KVNamespace,
  slug: string,
  title: string,
  pngBuffer: ArrayBuffer,
): Promise<FlyerStoredMeta> {
  await kv.put(`FLYER_PNG:${slug}`, pngBuffer);
  const metaMap = await getFlyersMetadata(kv);
  const entry: FlyerStoredMeta = {
    slug,
    title,
    sizeBytes: pngBuffer.byteLength,
    updatedAt: Date.now(),
  };
  metaMap[slug] = entry;
  await kv.put(FLYER_META_KEY, JSON.stringify(metaMap));
  return entry;
}

export async function getFlyerBinary(kv: KVNamespace, slug: string): Promise<ArrayBuffer | null> {
  return kv.get(`FLYER_PNG:${slug}`, 'arrayBuffer');
}

export async function getBrandLogoMeta(kv: KVNamespace): Promise<BrandLogoMeta | null> {
  return kv.get<BrandLogoMeta>(BRAND_META_KEY, 'json');
}

export async function putBrandLogoBinary(
  kv: KVNamespace,
  contentType: 'image/webp' | 'image/png',
  buffer: ArrayBuffer,
): Promise<BrandLogoMeta> {
  await kv.put(BRAND_BIN_KEY, buffer);
  const meta: BrandLogoMeta = {
    logoUpdatedAt: Date.now(),
    contentType,
    sizeBytes: buffer.byteLength,
  };
  await kv.put(BRAND_META_KEY, JSON.stringify(meta));
  return meta;
}

export async function getBrandLogoBinary(
  kv: KVNamespace,
): Promise<{ buffer: ArrayBuffer; contentType: string } | null> {
  const [buffer, meta] = await Promise.all([kv.get(BRAND_BIN_KEY, 'arrayBuffer'), getBrandLogoMeta(kv)]);
  if (!buffer) return null;
  return {
    buffer,
    contentType: meta?.contentType || 'image/webp',
  };
}

export async function deleteBrandLogo(kv: KVNamespace): Promise<void> {
  await Promise.all([kv.delete(BRAND_BIN_KEY), kv.delete(BRAND_META_KEY)]);
}

function splashBinKey(slot: string): string {
  if (slot === 'mobile-render') return 'BRAND_SPLASH_RENDER:mobile';
  if (slot === 'desktop-render') return 'BRAND_SPLASH_RENDER:desktop';
  if (slot === 'mobile-bg') return 'BRAND_SPLASH_MOBILE_BG_BIN';
  if (slot === 'desktop-bg') return 'BRAND_SPLASH_DESKTOP_BG_BIN';
  if (slot === 'logo') return 'BRAND_SPLASH_LOGO_BIN';
  return `BRAND_SPLASH_LAYER:${slot}`;
}

function collectUsedSplashAssetKeys(cfg: BrandSplashConfig): Set<string> {
  const keys = new Set<string>();
  for (const layer of [...cfg.mobile.layers, ...cfg.desktop.layers]) {
    if (layer.type === 'image' && layer.assetKey) keys.add(layer.assetKey);
  }
  return keys;
}

export async function getBrandSplashConfig(kv: KVNamespace): Promise<BrandSplashConfig> {
  const raw = await kv.get<unknown>(SPLASH_CONFIG_KEY, 'json');
  const parsed = BrandSplashConfigSchema.safeParse(raw);
  return parsed.success ? parsed.data : DEFAULT_BRAND_SPLASH_CONFIG;
}

export async function saveBrandSplashConfig(
  kv: KVNamespace,
  config: BrandSplashConfig,
): Promise<BrandSplashConfig> {
  const valid = BrandSplashConfigSchema.parse(config);
  const currentTypes = (await kv.get<Record<string, string>>(SPLASH_TYPES_KEY, 'json')) || {};
  const usedLayerKeys = collectUsedSplashAssetKeys(valid);
  const nextTypes: Record<string, string> = {};
  const deletes: Promise<void>[] = [];

  for (const [k, mime] of Object.entries(currentTypes)) {
    const keepRender =
      (k === 'mobile-render' && valid.mobileRenderUpdatedAt > 0) ||
      (k === 'desktop-render' && valid.desktopRenderUpdatedAt > 0);
    if (keepRender || usedLayerKeys.has(k)) {
      nextTypes[k] = mime;
    } else {
      deletes.push(kv.delete(splashBinKey(k)));
    }
  }

  await Promise.all([
    ...deletes,
    kv.put(SPLASH_TYPES_KEY, JSON.stringify(nextTypes)),
    kv.put(SPLASH_CONFIG_KEY, JSON.stringify(valid)),
  ]);
  return valid;
}

export async function putSplashAssetBinary(
  kv: KVNamespace,
  slot: string,
  contentType: 'image/webp' | 'image/png',
  buffer: ArrayBuffer,
): Promise<{ updatedAt: number }> {
  const currentTypes = (await kv.get<Record<string, string>>(SPLASH_TYPES_KEY, 'json')) || {};
  const updatedAt = Date.now();
  const nextTypes = { ...currentTypes, [slot]: contentType };
  await Promise.all([
    kv.put(splashBinKey(slot), buffer),
    kv.put(SPLASH_TYPES_KEY, JSON.stringify(nextTypes)),
  ]);
  return { updatedAt };
}

export async function getSplashAssetBinary(
  kv: KVNamespace,
  slot: string,
): Promise<{ buffer: ArrayBuffer; contentType: string } | null> {
  const [buffer, types] = await Promise.all([
    kv.get(splashBinKey(slot), 'arrayBuffer'),
    kv.get<Record<string, string>>(SPLASH_TYPES_KEY, 'json'),
  ]);
  if (!buffer) return null;
  return {
    buffer,
    contentType: types?.[slot] || 'image/webp',
  };
}

export async function deleteAllSplashAssets(kv: KVNamespace): Promise<BrandSplashConfig> {
  const [types, cfg] = await Promise.all([
    kv.get<Record<string, string>>(SPLASH_TYPES_KEY, 'json'),
    getBrandSplashConfig(kv),
  ]);
  const keysToDelete = new Set<string>([
    'mobile-render',
    'desktop-render',
    ...LEGACY_SPLASH_SLOTS,
    ...Object.keys(types || {}),
    ...collectUsedSplashAssetKeys(cfg),
  ]);
  await Promise.all([
    ...[...keysToDelete].map((k) => kv.delete(splashBinKey(k))),
    kv.delete(SPLASH_TYPES_KEY),
    kv.delete(SPLASH_CONFIG_KEY),
  ]);
  return DEFAULT_BRAND_SPLASH_CONFIG;
}
