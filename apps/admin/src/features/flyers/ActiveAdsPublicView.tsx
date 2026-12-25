import { isSameChileDay } from '@wcambios/domain';
import { DynamicAdsGallery, LoadingOverlay, useToast } from '@wcambios/ui';
import { Sparkles } from 'lucide-react';
import { useMemo, useState } from 'react';
import { PinModal } from '../../components/PinModal.tsx';
import { useAdminData } from '../../context/AdminDataContext.tsx';
import { API_BASE, adminApi } from '../../services/adminApi.ts';
import { useAdminDynamicContext } from '../canvas-editor/useAdminDynamicContext.ts';
import { renderAndUploadAdminAds } from './renderAdsPipeline.ts';

interface ActiveAdsPublicViewProps {
  onOpenManager: () => void;
}

/**
 * Vista de la pestaña "Publicidad" en Admin:
 * conserva la estructura original de "Generador Nativo de Publicidad" + botón "Gestor" a la derecha de "Refrescar".
 */
export function ActiveAdsPublicView({ onOpenManager }: ActiveAdsPublicViewProps) {
  const {
    adCampaigns,
    lastFlyersAt,
    setAdCampaigns,
    setLastFlyersAt,
    setAdsContextUpdatedAt,
    reloading,
    adsBackgroundSyncing,
    refreshState,
  } = useAdminData();
  const dynamicContext = useAdminDynamicContext();
  const { showToast } = useToast();
  const [pinOpen, setPinOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const visibleCampaigns = useMemo(
    () =>
      adCampaigns
        .filter((c) => c.showAdmin)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [adCampaigns],
  );

  const needsDailyGenerate = !isSameChileDay(lastFlyersAt);

  const handleGenerateAndSaveAll = async (pin: string) => {
    setBusy(true);
    try {
      await adminApi.verifyPin(pin);
      setPinOpen(false);
      const result = await renderAndUploadAdminAds(pin);
      setAdCampaigns(result.campaigns);
      setLastFlyersAt(result.lastFlyersAt);
      setAdsContextUpdatedAt(result.lastFlyersAt);
      await refreshState(true);
      showToast(
        `${result.uploadedCount} publicidad${result.uploadedCount === 1 ? '' : 'es'} PNG guardada${result.uploadedCount === 1 ? '' : 's'} en KV`,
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
        loading={reloading || busy || adsBackgroundSyncing}
        needsDailyGenerate={needsDailyGenerate}
        lastFlyersAt={lastFlyersAt}
        onRefresh={async () => {
          setRefreshing(true);
          try {
            await refreshState(true);
            showToast('Tasas y publicidades actualizadas', 'success');
          } finally {
            setRefreshing(false);
          }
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
        loadingLabel="Verificando PIN..."
        icon={<Sparkles className="h-4 w-4 shrink-0 text-accent" />}
        title="Autorizar Publicidades"
        description={`Ingresa el PIN general de 6 dígitos para generar y guardar en KV los PNGs actuales (${visibleCampaigns.length} activos).`}
        onConfirm={handleGenerateAndSaveAll}
      />

      <LoadingOverlay
        open={(busy && !pinOpen) || refreshing}
        label={
          busy
            ? 'Renderizando PNGs paralelos y publicando en KV...'
            : 'Actualizando tasas y publicidades...'
        }
      />
    </>
  );
}
