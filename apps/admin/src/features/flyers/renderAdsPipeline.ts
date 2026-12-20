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
 * Pipeline compartido para renderizar y guardar en KV los PNGs activos de Admin
 * con datos frescos del servidor y la marca de fecha/hora exacta del momento de ejecución.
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
    .filter((c) => c.showAdmin)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  let latestCampaigns = calcState.adCampaigns || [];
  let uploadedCount = 0;
  let lastFlyersAt = calcState.lastFlyersAt || 0;

  for (const camp of activeCampaigns) {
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
    const res = await adminApi.uploadAdRender(camp.id, blob, pin);
    latestCampaigns = res.campaigns;
    if (res.lastFlyersAt) lastFlyersAt = res.lastFlyersAt;
    uploadedCount += 1;
  }

  return {
    campaigns: latestCampaigns,
    uploadedCount,
    lastFlyersAt: lastFlyersAt || actionTs,
  };
}
