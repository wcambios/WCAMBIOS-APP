import {
  AD_FORMAT_DIMENSIONS,
  DynamicAdsGallery,
  renderCompositionToBlob,
  resolveAdAssetUrl,
  useToast,
} from '@wcambios/ui';
import { Sparkles } from 'lucide-react';
import { useMemo, useState } from 'react';
import { PinModal } from '../../components/PinModal.tsx';
import { useAdminData } from '../../context/AdminDataContext.tsx';
import { API_BASE, adminApi } from '../../services/adminApi.ts';
import { useAdminDynamicContext } from '../canvas-editor/useAdminDynamicContext.ts';

interface ActiveAdsPublicViewProps {
  onOpenManager: () => void;
}

/**
 * Vista de la pestaña "Publicidad" en Admin:
 * conserva la estructura original de "Generador Nativo de Publicidad" + botón "Gestor" a la derecha de "Refrescar".
 */
export function ActiveAdsPublicView({ onOpenManager }: ActiveAdsPublicViewProps) {
  const { adCampaigns, setAdCampaigns, reloading, refreshState } = useAdminData();
  const dynamicContext = useAdminDynamicContext();
  const { showToast } = useToast();
  const [pinOpen, setPinOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const visibleCampaigns = useMemo(
    () =>
      adCampaigns
        .filter((c) => c.showAdmin)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [adCampaigns],
  );

  const handleGenerateAndSaveAll = async (pin: string) => {
    setBusy(true);
    try {
      await adminApi.verifyPin(pin);
      setPinOpen(false);
      await refreshState(true);

      let latestCampaigns = adCampaigns;
      for (const camp of visibleCampaigns) {
        const dims = AD_FORMAT_DIMENSIONS[camp.format];
        const blob = await renderCompositionToBlob({
          width: dims.width,
          height: dims.height,
          bgColor: camp.bgColor,
          layers: camp.layers,
          resolveImageUrl: (assetKey, updatedAt) => resolveAdAssetUrl(API_BASE, assetKey, updatedAt),
          dynamicContext,
          mimeType: 'image/png',
          quality: 1,
        });
        const res = await adminApi.uploadAdRender(camp.id, blob, pin);
        latestCampaigns = res.campaigns;
      }
      setAdCampaigns(latestCampaigns);
      showToast(
        `${visibleCampaigns.length} publicidad${visibleCampaigns.length === 1 ? '' : 'es'} PNG guardada${visibleCampaigns.length === 1 ? '' : 's'} en KV`,
        'success',
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error generando y guardando PNGs', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <DynamicAdsGallery
        mode="admin"
        campaigns={visibleCampaigns}
        dynamicContext={dynamicContext}
        apiBase={API_BASE}
        loading={reloading || busy}
        onRefresh={async () => {
          await refreshState(true);
          showToast('Tasas y publicidades actualizadas', 'success');
        }}
        onOpenManager={onOpenManager}
        onRequestGenerateAndSaveAll={() => setPinOpen(true)}
      />

      <PinModal
        open={pinOpen}
        onClose={() => {
          if (!busy) setPinOpen(false);
        }}
        loading={busy}
        icon={<Sparkles className="h-4 w-4 shrink-0 text-accent" />}
        title="Autorizar Publicidades"
        description={`Ingresa el PIN general de 6 dígitos para generar y guardar en KV los PNGs actuales (${visibleCampaigns.length} activos).`}
        onConfirm={handleGenerateAndSaveAll}
      />
    </>
  );
}
