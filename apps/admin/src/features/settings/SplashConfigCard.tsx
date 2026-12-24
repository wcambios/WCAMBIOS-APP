import type { BrandSplashLayoutUpdate, CreativeLayer } from '@wcambios/domain';
import {
  Button,
  ConfirmModal,
  SubCard,
  renderCompositionToBlob,
  resolveSplashLayerUrl,
  useToast,
} from '@wcambios/ui';
import { Copy, LockKeyhole, Monitor, RotateCcw, Save, Smartphone } from 'lucide-react';
import { useEffect, useState } from 'react';
import { PinModal } from '../../components/PinModal.tsx';
import { useAdminData } from '../../context/AdminDataContext.tsx';
import { API_BASE, adminApi } from '../../services/adminApi.ts';
import { CreativeLayerStudio } from '../canvas-editor/CreativeLayerStudio.tsx';
import type { PreparedImageAsset } from './imagePrep.ts';

type ViewportMode = 'mobile' | 'desktop';
type SplashPinAction = 'save' | 'reset' | null;

/**
 * Constructor Multicapa de Pantalla de Carga (Splash Móvil 9:16 y PC 16:9).
 * Al guardar genera y publica 1 imagen compuesta final por vista en KV (0 dependencias de fuentes al arranque).
 */
export function SplashConfigCard() {
  const { brandSplash, setBrandSplash } = useAdminData();
  const { showToast } = useToast();

  const [viewport, setViewport] = useState<ViewportMode>('mobile');
  const [draft, setDraft] = useState<BrandSplashLayoutUpdate>({
    mobileRenderUpdatedAt: brandSplash.mobileRenderUpdatedAt,
    desktopRenderUpdatedAt: brandSplash.desktopRenderUpdatedAt,
    mobile: brandSplash.mobile,
    desktop: brandSplash.desktop,
  });
  const [pendingAssets, setPendingAssets] = useState<Record<string, PreparedImageAsset>>({});
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);
  const [pinAction, setPinAction] = useState<SplashPinAction>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setDraft({
      mobileRenderUpdatedAt: brandSplash.mobileRenderUpdatedAt,
      desktopRenderUpdatedAt: brandSplash.desktopRenderUpdatedAt,
      mobile: brandSplash.mobile,
      desktop: brandSplash.desktop,
    });
  }, [brandSplash]);

  const clearPendingPreviews = () => {
    Object.values(pendingAssets).forEach((a) => URL.revokeObjectURL(a.previewUrl));
    setPendingAssets({});
  };

  const activeProject = draft[viewport];
  const otherViewport: ViewportMode = viewport === 'mobile' ? 'desktop' : 'mobile';

  const resolveLayerImageUrl = (assetKey: string, updatedAt: number, layerId?: string): string => {
    if (layerId && pendingAssets[layerId]?.previewUrl) {
      return pendingAssets[layerId].previewUrl;
    }
    return resolveSplashLayerUrl(API_BASE, assetKey, updatedAt);
  };

  const handleCopyFromOther = () => {
    const source = draft[otherViewport];
    const clonedLayers: CreativeLayer[] = source.layers.map((l) => ({ ...l }));
    setDraft((prev) => ({
      ...prev,
      [viewport]: {
        bgColor: source.bgColor,
        grid: { ...source.grid },
        layers: clonedLayers,
      },
    }));
    showToast(
      `Capas copiadas desde ${otherViewport === 'mobile' ? 'Móvil 9:16' : 'PC 16:9'}`,
      'info',
    );
  };

  const handlePinConfirm = async (pin: string) => {
    if (!pinAction) return;
    setBusy(true);
    try {
      if (pinAction === 'reset') {
        const res = await adminApi.resetSplashConfig(pin);
        clearPendingPreviews();
        setBrandSplash(res.brandSplash);
        showToast('Pantalla de carga restaurada a valores de fábrica', 'success');
        setPinAction(null);
        return;
      }

      // 1. Subir solo imágenes nuevas o modificadas en pendingAssets
      const uploadedKeys: Record<string, { assetKey: string; updatedAt: number }> = {};
      const allLayers = [...draft.mobile.layers, ...draft.desktop.layers];
      for (const layer of allLayers) {
        if (layer.type !== 'image') continue;
        const pending = pendingAssets[layer.id];
        if (!pending || uploadedKeys[layer.id]) continue;
        const targetKey = layer.assetKey || `layer-${layer.id.replace(/[^a-zA-Z0-9_-]/g, '')}`;
        const saved = await adminApi.uploadSplashAsset(targetKey, pending.blob, pin);
        uploadedKeys[layer.id] = { assetKey: targetKey, updatedAt: saved.updatedAt };
      }

      const patchLayers = (list: CreativeLayer[]): CreativeLayer[] =>
        list.map((l) => {
          if (l.type === 'image' && uploadedKeys[l.id]) {
            return {
              ...l,
              assetKey: uploadedKeys[l.id].assetKey,
              updatedAt: uploadedKeys[l.id].updatedAt,
            };
          }
          return l;
        });

      const finalMobile = { ...draft.mobile, layers: patchLayers(draft.mobile.layers) };
      const finalDesktop = { ...draft.desktop, layers: patchLayers(draft.desktop.layers) };

      const resolveForRender = (assetKey: string, updatedAt: number, layerId?: string) =>
        resolveLayerImageUrl(assetKey, updatedAt, layerId);

      // 2. Pre-renderizar imagen compuesta final de alta calidad por vista con capas activas
      let mobileRenderTs = 0;
      if (finalMobile.layers.some((l) => l.visible)) {
        const blob = await renderCompositionToBlob({
          width: 1080,
          height: 1920,
          bgColor: finalMobile.bgColor,
          layers: finalMobile.layers,
          resolveImageUrl: resolveForRender,
          mimeType: 'image/webp',
          quality: 0.96,
        });
        const uploaded = await adminApi.uploadSplashAsset('mobile-render', blob, pin);
        mobileRenderTs = uploaded.updatedAt;
      }

      let desktopRenderTs = 0;
      if (finalDesktop.layers.some((l) => l.visible)) {
        const blob = await renderCompositionToBlob({
          width: 1920,
          height: 1080,
          bgColor: finalDesktop.bgColor,
          layers: finalDesktop.layers,
          resolveImageUrl: resolveForRender,
          mimeType: 'image/webp',
          quality: 0.96,
        });
        const uploaded = await adminApi.uploadSplashAsset('desktop-render', blob, pin);
        desktopRenderTs = uploaded.updatedAt;
      }

      const saved = await adminApi.saveSplashConfig(
        {
          mobileRenderUpdatedAt: mobileRenderTs,
          desktopRenderUpdatedAt: desktopRenderTs,
          mobile: finalMobile,
          desktop: finalDesktop,
        },
        pin,
      );
      clearPendingPreviews();
      setBrandSplash(saved.brandSplash);
      showToast('Pantalla de carga Móvil y PC publicada en KV', 'success');
      setPinAction(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error guardando pantalla de carga', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <SubCard
        headerLeft={
          <div className="leading-tight">
            <div className="text-sm font-extrabold text-primary">Pantalla de Carga (Splash Móvil y PC)</div>
            <div className="text-[11px] text-muted">
              Diseña por capas (imágenes y textos) y guarda una imagen compuesta de carga instantánea.
            </div>
          </div>
        }
        headerRight={
          <span className="rounded bg-accent-soft px-2 py-0.5 text-[10px] font-bold text-accent">
            {Object.keys(pendingAssets).length > 0 ? 'Cambios sin guardar' : 'KV'}
          </span>
        }
        footer={
          <div className="grid w-full grid-cols-2 gap-1.5 sm:flex sm:justify-end">
            <Button variant="secondary" disabled={busy} onClick={() => setPinAction('reset')} className="text-xs">
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Restaurar Fábrica</span>
            </Button>
            <Button disabled={busy} onClick={() => setConfirmSaveOpen(true)} className="text-xs">
              <Save className="h-3.5 w-3.5" />
              <span>Guardar Splash en KV</span>
              <LockKeyhole className="h-3 w-3 opacity-80" />
            </Button>
          </div>
        }
      >
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="grid flex-1 grid-cols-2 gap-1 rounded-md border border-subtle bg-input p-1 sm:max-w-xs">
              <button
                type="button"
                onClick={() => setViewport('mobile')}
                className={`inline-flex min-h-[34px] cursor-pointer items-center justify-center gap-1.5 rounded text-xs font-bold transition ${
                  viewport === 'mobile' ? 'selected-subtle shadow-btn' : 'text-muted hover:text-primary'
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" />
                <span>Móvil 9:16</span>
              </button>
              <button
                type="button"
                onClick={() => setViewport('desktop')}
                className={`inline-flex min-h-[34px] cursor-pointer items-center justify-center gap-1.5 rounded text-xs font-bold transition ${
                  viewport === 'desktop' ? 'selected-subtle shadow-btn' : 'text-muted hover:text-primary'
                }`}
              >
                <Monitor className="h-3.5 w-3.5" />
                <span>PC 16:9</span>
              </button>
            </div>

            <Button variant="secondary" onClick={handleCopyFromOther} className="text-xs">
              <Copy className="h-3.5 w-3.5 text-accent" />
              <span>Copiar de {otherViewport === 'mobile' ? 'Móvil' : 'PC'}</span>
            </Button>
          </div>

          <CreativeLayerStudio
            format={viewport === 'mobile' ? '9:16' : '16:9'}
            bgColor={activeProject.bgColor}
            grid={activeProject.grid}
            layers={activeProject.layers}
            resolveImageUrl={resolveLayerImageUrl}
            onChangeBgColor={(bgColor) =>
              setDraft((prev) => ({ ...prev, [viewport]: { ...prev[viewport], bgColor } }))
            }
            onChangeGrid={(grid) =>
              setDraft((prev) => ({ ...prev, [viewport]: { ...prev[viewport], grid } }))
            }
            onChangeLayers={(layers) =>
              setDraft((prev) => ({ ...prev, [viewport]: { ...prev[viewport], layers } }))
            }
            onStageLocalAsset={(layerId, asset) =>
              setPendingAssets((prev) => {
                if (prev[layerId]?.previewUrl) URL.revokeObjectURL(prev[layerId].previewUrl);
                return { ...prev, [layerId]: asset };
              })
            }
          />
        </div>
      </SubCard>

      <ConfirmModal
        open={confirmSaveOpen}
        title="Publicar Pantalla de Carga"
        description="Se generarán las imágenes compuestas finales para Móvil (9:16) y PC (16:9) y se publicarán para Admin y Cliente."
        confirmLabel="Continuar con PIN"
        variant="primary"
        onClose={() => setConfirmSaveOpen(false)}
        onConfirm={() => {
          setConfirmSaveOpen(false);
          setPinAction('save');
        }}
      />

      <PinModal
        open={pinAction !== null}
        onClose={() => {
          if (!busy) setPinAction(null);
        }}
        loading={busy}
        loadingLabel={
          pinAction === 'reset'
            ? 'Restaurando splash de fábrica...'
            : 'Renderizando splash Móvil/PC y guardando en KV...'
        }
        icon={<Smartphone className="h-4 w-4 shrink-0 text-accent" />}
        title={pinAction === 'reset' ? 'Restaurar Splash de Fábrica' : 'Guardar Splash en KV'}
        description={
          pinAction === 'reset'
            ? 'Ingresa el PIN general de 6 dígitos para borrar los renders/capas y volver a la pantalla de carga original.'
            : 'Ingresa el PIN general de 6 dígitos para publicar la pantalla de carga en Cloudflare KV.'
        }
        onConfirm={handlePinConfirm}
      />
    </>
  );
}
