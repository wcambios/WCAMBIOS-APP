import type { PublicRatesSnapshot } from '../types.ts';

const SNAPSHOT_KEY = 'PUBLIC_RATES_SNAPSHOT';
const FLYER_META_KEY = 'FLYERS_METADATA';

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
