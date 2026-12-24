import {
  AdCatalogSchema,
  DEFAULT_AD_CATALOG,
  buildDefaultNativeAdCampaigns,
  type AdCampaign,
  type AdCatalog,
} from '@wcambios/domain';

const AD_CATALOG_KEY = 'AD_CAMPAIGNS_CONFIG';
const AD_ASSET_TYPES_KEY = 'AD_ASSET_TYPES';
const AD_RENDER_IDS_KEY = 'AD_RENDER_IDS';
const AD_DEFAULTS_SEEDED_KEY = 'AD_NATIVE_DEFAULTS_V1_SEEDED';

export function isValidAdAssetKey(assetKey: string): boolean {
  return /^ad-[a-zA-Z0-9_-]{3,48}$/.test(assetKey);
}

export function isValidAdId(id: string): boolean {
  return /^[a-zA-Z0-9_-]{3,64}$/.test(id);
}

function adBinKey(assetKey: string): string {
  return `AD_ASSET:${assetKey}`;
}

function adRenderKey(campaignId: string): string {
  return `AD_RENDER:${campaignId}`;
}

function collectUsedAdAssets(catalog: AdCatalog): Set<string> {
  const keys = new Set<string>();
  for (const camp of catalog.campaigns) {
    for (const layer of camp.layers) {
      if (layer.type === 'image' && layer.assetKey && !layer.assetKey.startsWith('/')) {
        keys.add(layer.assetKey);
      }
    }
  }
  return keys;
}

export async function getAdCatalog(kv: KVNamespace): Promise<AdCatalog> {
  const [raw, seeded] = await Promise.all([
    kv.get<unknown>(AD_CATALOG_KEY, 'json'),
    kv.get(AD_DEFAULTS_SEEDED_KEY),
  ]);

  const parsed = raw !== null ? AdCatalogSchema.safeParse(raw) : null;
  const existing = parsed?.success ? parsed.data.campaigns : [];

  if (!seeded) {
    const defaults = buildDefaultNativeAdCampaigns(Date.now());
    const defaultIds = new Set(defaults.map((d) => d.id));
    const customs = existing.filter((c) => !defaultIds.has(c.id));
    const merged = [...defaults, ...customs].map((c, idx) => ({ ...c, sortOrder: idx }));
    const catalog: AdCatalog = { version: 1, campaigns: merged };
    await Promise.all([
      kv.put(AD_CATALOG_KEY, JSON.stringify(catalog)),
      kv.put(AD_DEFAULTS_SEEDED_KEY, '1'),
    ]);
    return catalog;
  }

  if (!parsed?.success) return DEFAULT_AD_CATALOG;
  const sorted = [...existing].sort((a, b) => a.sortOrder - b.sortOrder);
  return { version: 1, campaigns: sorted };
}

async function persistAdCatalogAndPrune(
  kv: KVNamespace,
  nextCampaigns: AdCampaign[],
  extraRenderIds: string[] = [],
): Promise<AdCatalog> {
  const normalized: AdCatalog = AdCatalogSchema.parse({
    version: 1,
    campaigns: nextCampaigns.map((c, idx) => ({ ...c, sortOrder: idx })),
  });
  const [currentTypes, currentRenderIds] = await Promise.all([
    kv.get<Record<string, string>>(AD_ASSET_TYPES_KEY, 'json'),
    kv.get<string[]>(AD_RENDER_IDS_KEY, 'json'),
  ]);
  const usedKeys = collectUsedAdAssets(normalized);
  const validCampaignIds = new Set(normalized.campaigns.map((c) => c.id));
  const nextTypes: Record<string, string> = {};
  const nextRenderIds: string[] = [];
  const deletes: Promise<void>[] = [];

  for (const [k, mime] of Object.entries(currentTypes || {})) {
    if (usedKeys.has(k)) {
      nextTypes[k] = mime;
    } else {
      deletes.push(kv.delete(adBinKey(k)));
    }
  }

  for (const id of Array.from(new Set([...(currentRenderIds || []), ...extraRenderIds]))) {
    if (validCampaignIds.has(id)) {
      nextRenderIds.push(id);
    } else {
      deletes.push(kv.delete(adRenderKey(id)));
    }
  }

  await Promise.all([
    ...deletes,
    kv.put(AD_ASSET_TYPES_KEY, JSON.stringify(nextTypes)),
    kv.put(AD_RENDER_IDS_KEY, JSON.stringify(nextRenderIds)),
    kv.put(AD_CATALOG_KEY, JSON.stringify(normalized)),
  ]);
  return normalized;
}

export async function upsertAdCampaign(kv: KVNamespace, campaign: AdCampaign): Promise<AdCatalog> {
  const current = await getAdCatalog(kv);
  const existsIdx = current.campaigns.findIndex((c) => c.id === campaign.id);
  const now = Date.now();
  const nextItem: AdCampaign = {
    ...campaign,
    renderUpdatedAt: 0,
    renderSizeBytes: 0,
    createdAt: existsIdx >= 0 ? current.campaigns[existsIdx].createdAt || now : now,
    updatedAt: now,
  };
  const nextCampaigns = [...current.campaigns];
  if (existsIdx >= 0) {
    nextCampaigns[existsIdx] = nextItem;
  } else {
    nextCampaigns.unshift(nextItem);
  }
  return persistAdCatalogAndPrune(kv, nextCampaigns);
}

export async function restoreDefaultNativeCampaigns(kv: KVNamespace): Promise<AdCatalog> {
  const current = await getAdCatalog(kv);
  const defaults = buildDefaultNativeAdCampaigns(Date.now());
  const defaultIds = new Set(defaults.map((d) => d.id));
  const customCampaigns = current.campaigns.filter((c) => !defaultIds.has(c.id));
  return persistAdCatalogAndPrune(kv, [...defaults, ...customCampaigns]);
}

export async function updateAdVisibility(
  kv: KVNamespace,
  id: string,
  patch: { showAdmin?: boolean; showClient?: boolean },
): Promise<AdCatalog | null> {
  const current = await getAdCatalog(kv);
  const idx = current.campaigns.findIndex((c) => c.id === id);
  if (idx < 0) return null;
  const nextCampaigns = current.campaigns.map((c, i) =>
    i === idx
      ? {
          ...c,
          showAdmin: patch.showAdmin ?? c.showAdmin,
          showClient: patch.showClient ?? c.showClient,
          updatedAt: Date.now(),
        }
      : c,
  );
  return persistAdCatalogAndPrune(kv, nextCampaigns);
}

export async function reorderAdCampaigns(kv: KVNamespace, orderedIds: string[]): Promise<AdCatalog> {
  const current = await getAdCatalog(kv);
  const map = new Map(current.campaigns.map((c) => [c.id, c]));
  const ordered: AdCampaign[] = [];
  for (const id of orderedIds) {
    const item = map.get(id);
    if (item) {
      ordered.push(item);
      map.delete(id);
    }
  }
  for (const rest of map.values()) {
    ordered.push(rest);
  }
  return persistAdCatalogAndPrune(kv, ordered);
}

export async function duplicateAdCampaign(
  kv: KVNamespace,
  id: string,
): Promise<{ catalog: AdCatalog; duplicatedId: string } | null> {
  const current = await getAdCatalog(kv);
  const idx = current.campaigns.findIndex((c) => c.id === id);
  if (idx < 0) return null;

  const source = current.campaigns[idx];
  const now = Date.now();
  const suffix = Math.random().toString(36).slice(2, 6);
  const newId = `ad-${now.toString(36)}-${suffix}`;
  const copyLabel = ' (Copia)';
  const baseTitle = source.title.trim().slice(0, 100 - copyLabel.length).trim();
  const nextTitle = `${baseTitle}${copyLabel}`;

  const currentTypes = (await kv.get<Record<string, string>>(AD_ASSET_TYPES_KEY, 'json')) || {};
  const nextTypes: Record<string, string> = { ...currentTypes };
  const binaryCopies: Promise<void>[] = [];

  const clonedLayers = await Promise.all(
    source.layers.map(async (layer, layerIdx) => {
      const nextLayerId = `${layer.type === 'image' ? 'img' : 'txt'}-${now.toString(36)}-${layerIdx}-${suffix}`;
      if (layer.type !== 'image' || !layer.assetKey || layer.assetKey.startsWith('/')) {
        return { ...layer, id: nextLayerId };
      }

      const bin = await kv.get(adBinKey(layer.assetKey), 'arrayBuffer');
      if (!bin) {
        return { ...layer, id: nextLayerId };
      }
      const nextAssetKey = `ad-${newId.slice(-8)}-${layerIdx}-${suffix}`.slice(0, 48);
      nextTypes[nextAssetKey] = currentTypes[layer.assetKey] || 'image/webp';
      binaryCopies.push(kv.put(adBinKey(nextAssetKey), bin));
      return { ...layer, id: nextLayerId, assetKey: nextAssetKey, updatedAt: now };
    }),
  );

  let renderUpdatedAt = 0;
  let renderSizeBytes = 0;
  if (source.renderUpdatedAt > 0) {
    const renderBuf = await kv.get(adRenderKey(source.id), 'arrayBuffer');
    if (renderBuf) {
      renderUpdatedAt = now;
      renderSizeBytes = renderBuf.byteLength;
      const renderIds = Array.from(
        new Set([...((await kv.get<string[]>(AD_RENDER_IDS_KEY, 'json')) || []), newId]),
      );
      binaryCopies.push(kv.put(adRenderKey(newId), renderBuf));
      binaryCopies.push(kv.put(AD_RENDER_IDS_KEY, JSON.stringify(renderIds)));
    }
  }

  if (binaryCopies.length > 0) {
    await Promise.all([...binaryCopies, kv.put(AD_ASSET_TYPES_KEY, JSON.stringify(nextTypes))]);
  }

  const clone: AdCampaign = {
    ...source,
    id: newId,
    title: nextTitle,
    grid: { ...source.grid },
    layers: clonedLayers,
    renderUpdatedAt,
    renderSizeBytes,
    createdAt: now,
    updatedAt: now,
  };

  const nextCampaigns = [...current.campaigns];
  nextCampaigns.splice(idx + 1, 0, clone);
  const catalog = await persistAdCatalogAndPrune(kv, nextCampaigns);
  return { catalog, duplicatedId: newId };
}

export async function deleteAdCampaign(kv: KVNamespace, id: string): Promise<AdCatalog | null> {
  const current = await getAdCatalog(kv);
  if (!current.campaigns.some((c) => c.id === id)) return null;
  const remaining = current.campaigns.filter((c) => c.id !== id);
  return persistAdCatalogAndPrune(kv, remaining);
}

export async function putAdAssetBinary(
  kv: KVNamespace,
  assetKey: string,
  contentType: 'image/webp' | 'image/png',
  buffer: ArrayBuffer,
): Promise<{ assetKey: string; updatedAt: number }> {
  const currentTypes = (await kv.get<Record<string, string>>(AD_ASSET_TYPES_KEY, 'json')) || {};
  const nextTypes = { ...currentTypes, [assetKey]: contentType };
  await Promise.all([
    kv.put(adBinKey(assetKey), buffer),
    kv.put(AD_ASSET_TYPES_KEY, JSON.stringify(nextTypes)),
  ]);
  return { assetKey, updatedAt: Date.now() };
}

export async function getAdAssetBinary(
  kv: KVNamespace,
  assetKey: string,
): Promise<{ buffer: ArrayBuffer; contentType: string } | null> {
  const [buffer, types] = await Promise.all([
    kv.get(adBinKey(assetKey), 'arrayBuffer'),
    kv.get<Record<string, string>>(AD_ASSET_TYPES_KEY, 'json'),
  ]);
  if (!buffer) return null;
  return {
    buffer,
    contentType: types?.[assetKey] || 'image/webp',
  };
}

export async function putAdCampaignRenderBinaryOnly(
  kv: KVNamespace,
  campaignId: string,
  pngBuffer: ArrayBuffer,
): Promise<{ id: string; renderUpdatedAt: number; renderSizeBytes: number } | null> {
  const current = await getAdCatalog(kv);
  if (!current.campaigns.some((c) => c.id === campaignId)) return null;
  const now = Date.now();
  await kv.put(adRenderKey(campaignId), pngBuffer);
  return {
    id: campaignId,
    renderUpdatedAt: now,
    renderSizeBytes: pngBuffer.byteLength,
  };
}

export async function finalizeAdCampaignRenders(
  kv: KVNamespace,
  items: Array<{ id: string; renderUpdatedAt: number; renderSizeBytes: number }>,
  unifiedTimestamp?: number,
): Promise<AdCatalog> {
  const current = await getAdCatalog(kv);
  const byId = new Map(items.map((item) => [item.id, item]));
  const nextCampaigns = current.campaigns.map((c) => {
    const match = byId.get(c.id);
    return match
      ? {
          ...c,
          renderUpdatedAt: unifiedTimestamp ?? match.renderUpdatedAt,
          renderSizeBytes: match.renderSizeBytes,
        }
      : c;
  });
  return persistAdCatalogAndPrune(
    kv,
    nextCampaigns,
    items.map((it) => it.id),
  );
}

export async function putAdCampaignRender(
  kv: KVNamespace,
  campaignId: string,
  pngBuffer: ArrayBuffer,
): Promise<AdCatalog | null> {
  const current = await getAdCatalog(kv);
  const idx = current.campaigns.findIndex((c) => c.id === campaignId);
  if (idx < 0) return null;

  const now = Date.now();
  const renderIds = Array.from(
    new Set([...((await kv.get<string[]>(AD_RENDER_IDS_KEY, 'json')) || []), campaignId]),
  );

  await Promise.all([
    kv.put(adRenderKey(campaignId), pngBuffer),
    kv.put(AD_RENDER_IDS_KEY, JSON.stringify(renderIds)),
  ]);

  const nextCampaigns = current.campaigns.map((c, i) =>
    i === idx ? { ...c, renderUpdatedAt: now, renderSizeBytes: pngBuffer.byteLength } : c,
  );
  return persistAdCatalogAndPrune(kv, nextCampaigns);
}

export async function getAdCampaignRender(kv: KVNamespace, campaignId: string): Promise<ArrayBuffer | null> {
  return kv.get(adRenderKey(campaignId), 'arrayBuffer');
}
