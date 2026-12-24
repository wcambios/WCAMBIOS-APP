import type { AdCampaign } from '@wcambios/domain';
import { AD_FORMAT_DIMENSIONS, renderCompositionToBlob, resolveAdAssetUrl } from '@wcambios/ui';
import { API_BASE, adminApi } from '../../services/adminApi.ts';
import { buildDynamicAdsContext } from '../canvas-editor/useAdminDynamicContext.ts';

export interface RenderAdsPipelineResult {
  campaigns: AdCampaign[];
  uploadedCount: number;
  lastFlyersAt: number;
}

/**
 * Pipeline paralelo para renderizar y guardar en KV los PNGs activos (Admin y Cliente)
 * en lotes binarios independientes y una única finalización atómica en catálogo/D1/snapshot.
 */
export async function renderAndUploadAdminAds(pin: string): Promise<RenderAdsPipelineResult> {
  const [calcState, settings] = await Promise.all([
    adminApi.getCalculatorState(),
    adminApi.getSettings().catch(() => null),
  ]);

  const actionTs = Date.now();
  const freshContext = buildDynamicAdsContext({
    routes: calcState.routes,
    referenceDollars: calcState.referenceDollars,
    lastPublishedAt: calcState.lastPublishedAt || actionTs,
    adsUpdatedAt: actionTs,
    settings,
  });

  const activeCampaigns = (calcState.adCampaigns || [])
    .filter((c) => c.showAdmin || c.showClient)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  if (activeCampaigns.length === 0) {
    return {
      campaigns: calcState.adCampaigns || [],
      uploadedCount: 0,
      lastFlyersAt: calcState.lastFlyersAt || 0,
    };
  }

  const uploadedItems = await Promise.all(
    activeCampaigns.map(async (camp) => {
      const dims = AD_FORMAT_DIMENSIONS[camp.format];
      const blob = await renderCompositionToBlob({
        width: dims.width,
        height: dims.height,
        bgColor: camp.bgColor,
        layers: camp.layers,
        resolveImageUrl: (assetKey, updatedAt) => resolveAdAssetUrl(API_BASE, assetKey, updatedAt),
        dynamicContext: freshContext,
        mimeType: 'image/png',
        quality: 1,
      });
      return adminApi.uploadAdRenderBinaryOnly(camp.id, blob, pin);
    }),
  );

  const finalized = await adminApi.finalizeAdRenders(
    uploadedItems.map((item) => ({
      id: item.id,
      renderUpdatedAt: item.renderUpdatedAt,
      renderSizeBytes: item.renderSizeBytes,
    })),
    pin,
  );

  return {
    campaigns: finalized.campaigns,
    uploadedCount: uploadedItems.length,
    lastFlyersAt: finalized.lastFlyersAt || actionTs,
  };
}
