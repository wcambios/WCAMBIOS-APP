import {
  formatDateTimeCL,
  formatDateTimeSecondsCL,
  getChileNowParts,
  getDynamicContextTimestamp,
  type AdCampaign,
  type AdCampaignFormat,
  type DynamicAdsContext,
} from '@wcambios/domain';
import { Download, Image as ImageIcon, LayoutGrid, LockKeyhole, Megaphone, RefreshCw, Rows3, Share2, Sparkles, ZoomIn } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { resolveAdAssetUrl } from '../brandLogo.ts';
import { renderCompositionToBlob } from '../utils/compositeRenderer.ts';
import { triggerBlobDownload } from '../utils/download.ts';
import { Button } from './Button.tsx';
import { DynamicLayerCanvasPreview } from './DynamicLayerCanvasPreview.tsx';
import { IconButton } from './IconButton.tsx';
import { Modal } from './Modal.tsx';
import { SectionCard } from './SectionCard.tsx';
import { LoadingOverlay } from './Spinner.tsx';
import { useToast } from './ToastProvider.tsx';

export const AD_FORMAT_DIMENSIONS: Record<AdCampaignFormat, { width: number; height: number; badge: string }> = {
  '1:1': { width: 1080, height: 1080, badge: '1:1' },
  '16:9': { width: 1920, height: 1080, badge: '16:9' },
  '9:16': { width: 1080, height: 1920, badge: '9:16' },
};

/** Clases de tamaño para que el modal + Ampliar se ajuste a 10px arriba/abajo en PC sin scroll vertical. */
export const AD_ZOOM_CONTAINER_CLASS: Record<AdCampaignFormat, string> = {
  '1:1': 'w-[min(100%,calc(100dvh-96px))] aspect-square mx-auto',
  '16:9': 'w-[min(100%,calc((100dvh-96px)*16/9))] aspect-video mx-auto',
  '9:16': 'w-[min(100%,calc((100dvh-96px)*9/16))] aspect-[9/16] mx-auto',
};

interface DynamicAdsGalleryProps {
  mode: 'admin' | 'client';
  campaigns: AdCampaign[];
  dynamicContext: DynamicAdsContext;
  apiBase: string;
  loading?: boolean;
  needsDailyGenerate?: boolean;
  lastFlyersAt?: number;
  onRefresh?: () => Promise<void> | void;
  onOpenManager?: () => void;
  onRequestGenerateAndSaveAll?: () => void;
  containerClassName?: string;
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 250);
}

function safeFileSlug(camp: AdCampaign): string {
  return camp.title.toLowerCase().replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || camp.id;
}

/**
 * Vista de Publicidad compartida:
 * - mode="admin": conserva exactamente la estructura de "Generador Nativo de Publicidad"
 *   (Refrescar + Gestor, Generar y Guardar PNG, Descargar todos, Compartir todos, + Ampliar, KB/fecha, descarga y share).
 * - mode="client": título "Publicidad y Avisos", subtítulo "Banners informativos y tasas actualizadas en vivo",
 *   tarjetas limpias únicamente con el banner "+ Ampliar" (solo lectura).
 */
export function DynamicAdsGallery({
  mode,
  campaigns,
  dynamicContext,
  apiBase,
  loading = false,
  needsDailyGenerate = false,
  lastFlyersAt = 0,
  onRefresh,
  onOpenManager,
  onRequestGenerateAndSaveAll,
  containerClassName = 'flex h-[calc(100dvh-55px-env(safe-area-inset-top)-env(safe-area-inset-bottom))] flex-col gap-1.5 sm:h-[calc(100dvh-73px)] sm:gap-2.5',
}: DynamicAdsGalleryProps) {
  const { showToast } = useToast();
  const [busyLabel, setBusyLabel] = useState<string | null>(null);
  const [zoomCampaign, setZoomCampaign] = useState<AdCampaign | null>(null);
  const [mobileCols, setMobileCols] = useState<1 | 2>(1);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false,
  );
  const blobCacheRef = useRef<Map<string, Blob>>(new Map());

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 640);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const resolveUrl = (assetKey: string, updatedAt: number) =>
    resolveAdAssetUrl(apiBase, assetKey, updatedAt);

  // Huella completa del contexto dinámico para invalidar descargas ante cambios en tasas, dólares, notas o recargas
  const contextSignature = useMemo(
    () =>
      JSON.stringify({
        publishedAt: dynamicContext.publishedAt || 0,
        adsUpdatedAt: dynamicContext.adsUpdatedAt || 0,
        routes: dynamicContext.routes,
        referenceDollars: dynamicContext.referenceDollars,
        flyerNotes: dynamicContext.flyerNotes || {},
        mobileRecharges: dynamicContext.mobileRecharges || [],
      }),
    [dynamicContext],
  );

  useEffect(() => {
    blobCacheRef.current.clear();
  }, [contextSignature]);

  const getCampaignCacheKey = (camp: AdCampaign) =>
    `${camp.id}:${camp.updatedAt}:${camp.renderUpdatedAt || 0}:${camp.layers.length}:${contextSignature}`;

  const renderPngBlob = async (camp: AdCampaign): Promise<Blob> => {
    const key = getCampaignCacheKey(camp);
    const cached = blobCacheRef.current.get(key);
    if (cached) return cached;

    const dims = AD_FORMAT_DIMENSIONS[camp.format];
    const blob = await renderCompositionToBlob({
      width: dims.width,
      height: dims.height,
      bgColor: camp.bgColor,
      layers: camp.layers,
      resolveImageUrl: resolveUrl,
      dynamicContext,
      mimeType: 'image/png',
      quality: 1,
    });
    blobCacheRef.current.set(key, blob);
    return blob;
  };

  // Pre-renderiza PNGs en segundo plano en Admin para que al pulsar Descargar en móvil dispare dentro del gesto de usuario (0ms async)
  useEffect(() => {
    if (mode !== 'admin' || campaigns.length === 0) return;
    let cancelled = false;
    const prewarm = async () => {
      for (const camp of campaigns) {
        if (cancelled) return;
        const key = `${camp.id}:${camp.updatedAt}:${camp.renderUpdatedAt || 0}:${camp.layers.length}:${contextSignature}`;
        if (blobCacheRef.current.has(key)) continue;
        try {
          const dims = AD_FORMAT_DIMENSIONS[camp.format];
          const blob = await renderCompositionToBlob({
            width: dims.width,
            height: dims.height,
            bgColor: camp.bgColor,
            layers: camp.layers,
            resolveImageUrl: (assetKey, updatedAt) => resolveAdAssetUrl(apiBase, assetKey, updatedAt),
            dynamicContext,
            mimeType: 'image/png',
            quality: 1,
          });
          if (!cancelled) {
            blobCacheRef.current.set(key, blob);
          }
        } catch {
          // reintento bajo demanda al pulsar botón
        }
      }
    };
    const timer = window.setTimeout(() => void prewarm(), 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [mode, campaigns, dynamicContext, contextSignature, apiBase]);

  const handleDownloadOne = async (camp: AdCampaign) => {
    const filename = `WCAMBIOS-${safeFileSlug(camp)}.png`;
    const cached = blobCacheRef.current.get(getCampaignCacheKey(camp));
    if (cached) {
      triggerBlobDownload(cached, filename);
      showToast('PNG descargado con tasas actualizadas', 'success');
      return;
    }

    setBusyLabel(`Generando PNG (${camp.title})...`);
    try {
      const blob = await renderPngBlob(camp);
      triggerBlobDownload(blob, filename);
      showToast('PNG descargado con tasas actualizadas', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : `No se pudo descargar ${camp.title}`, 'error');
    } finally {
      setBusyLabel(null);
    }
  };

  const handleShareOne = async (camp: AdCampaign) => {
    const filename = `WCAMBIOS-${safeFileSlug(camp)}.png`;
    const cached = blobCacheRef.current.get(getCampaignCacheKey(camp));
    try {
      const blob = cached || (await (() => {
        setBusyLabel(`Preparando envío (${camp.title})...`);
        return renderPngBlob(camp);
      })());
      const file = new File([blob], filename, { type: 'image/png' });
      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ title: `WCAMBIOS — ${camp.title}`, files: [file] });
      } else {
        triggerBlobDownload(blob, filename);
        showToast(
          typeof window !== 'undefined' && !window.isSecureContext
            ? 'Compartir requiere HTTPS; PNG descargado directo'
            : 'Tu navegador no admite Share directo; PNG descargado',
          'info',
        );
      }
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        try {
          const blob = cached || (await renderPngBlob(camp));
          triggerBlobDownload(blob, filename);
          showToast('PNG descargado en tu dispositivo', 'info');
        } catch {
          showToast('No se pudo compartir ni descargar el archivo', 'error');
        }
      }
    } finally {
      setBusyLabel(null);
    }
  };

  const handleDownloadAll = async () => {
    if (campaigns.length === 0) {
      showToast('No hay publicidades activas', 'error');
      return;
    }

    // Disparar inmediatamente los blobs ya cacheados dentro del gesto táctil del usuario
    const uncached: AdCampaign[] = [];
    let count = 0;
    for (const camp of campaigns) {
      const cached = blobCacheRef.current.get(getCampaignCacheKey(camp));
      if (cached) {
        triggerBlobDownload(cached, `WCAMBIOS-${safeFileSlug(camp)}.png`);
        count += 1;
      } else {
        uncached.push(camp);
      }
    }

    if (uncached.length === 0) {
      showToast(`${count} publicidades descargadas`, 'success');
      return;
    }

    setBusyLabel(`Descargando ${uncached.length} publicidades...`);
    try {
      for (const camp of uncached) {
        const blob = await renderPngBlob(camp);
        triggerBlobDownload(blob, `WCAMBIOS-${safeFileSlug(camp)}.png`);
        count += 1;
        await new Promise((r) => setTimeout(r, 120));
      }
      if (count > 0) showToast(`${count} publicidades descargadas`, 'success');
    } catch {
      showToast('No se pudieron descargar todas las publicidades', 'error');
    } finally {
      setBusyLabel(null);
    }
  };

  const handleShareAll = async () => {
    if (campaigns.length === 0) {
      showToast('No hay publicidades activas', 'error');
      return;
    }
    setBusyLabel(`Preparando ${campaigns.length} publicidades...`);
    try {
      const files: File[] = [];
      for (const camp of campaigns) {
        const blob = await renderPngBlob(camp);
        files.push(new File([blob], `WCAMBIOS-${safeFileSlug(camp)}.png`, { type: 'image/png' }));
      }
      if (navigator.share && navigator.canShare?.({ files })) {
        await navigator.share({ title: 'WCAMBIOS — Tasas del Día', files });
      } else {
        setBusyLabel(null);
        await handleDownloadAll();
        showToast(
          typeof window !== 'undefined' && !window.isSecureContext
            ? 'Compartir múltiple requiere HTTPS; descargando PNGs'
            : 'Tu navegador no admite compartir múltiple; descargando todos',
          'info',
        );
      }
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        showToast('No se pudieron compartir los flyers', 'error');
      }
    } finally {
      setBusyLabel(null);
    }
  };

  const allowZoom = !isMobile || mobileCols === 2;

  const mobileLayoutToggle = (
    <div
      role="group"
      aria-label="Columnas en móvil"
      className="inline-flex shrink-0 items-center rounded border border-subtle bg-input p-0.5 sm:hidden"
    >
      <button
        type="button"
        onClick={() => setMobileCols(1)}
        className={`inline-flex min-h-[28px] cursor-pointer items-center gap-1 rounded px-2 text-[11px] font-bold transition ${
          mobileCols === 1 ? 'selected-subtle shadow-btn' : 'text-muted hover:text-primary'
        }`}
      >
        <Rows3 className="h-3.5 w-3.5" />
        <span>1 Col</span>
      </button>
      <button
        type="button"
        onClick={() => setMobileCols(2)}
        className={`inline-flex min-h-[28px] cursor-pointer items-center gap-1 rounded px-2 text-[11px] font-bold transition ${
          mobileCols === 2 ? 'selected-subtle shadow-btn' : 'text-muted hover:text-primary'
        }`}
      >
        <LayoutGrid className="h-3.5 w-3.5" />
        <span>2 Cols</span>
      </button>
    </div>
  );

  const effectiveTimestamp = getDynamicContextTimestamp(dynamicContext);
  const nowParts = getChileNowParts(new Date(effectiveTimestamp));
  const flyersSyncLabel = lastFlyersAt > 0 ? formatDateTimeSecondsCL(lastFlyersAt) : 'Sin registro';

  return (
    <div className={containerClassName}>
      <LoadingOverlay open={busyLabel !== null} label={busyLabel || 'Procesando...'} />

      {mode === 'admin' ? (
        <SectionCard
          title="Generador Nativo de Publicidad"
          icon={<ImageIcon className="h-4 w-4 shrink-0 text-accent" />}
          actionsAlign="end"
          className="shrink-0"
          subtitle={
            <>
              <div>{`${nowParts.title} · ${nowParts.dateLabel} | Sync Flyers: ${flyersSyncLabel}`}</div>
              <div>Renderiza y guarda los PNGs con las tasas publicadas actuales en KV (requiere PIN general).</div>
            </>
          }
          actions={
            <>
              <Button
                variant="secondary"
                onClick={() => {
                  blobCacheRef.current.clear();
                  void onRefresh?.();
                }}
                disabled={loading || busyLabel !== null}
                className="text-xs"
              >
                <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
                Refrescar
              </Button>
              {onOpenManager && (
                <Button
                  variant="secondary"
                  onClick={onOpenManager}
                  disabled={busyLabel !== null}
                  className="text-xs"
                >
                  <Megaphone className="h-4 w-4 text-accent" />
                  Gestor
                </Button>
              )}
              {onRequestGenerateAndSaveAll && (
                <Button
                  variant={needsDailyGenerate ? 'danger' : 'primary'}
                  onClick={onRequestGenerateAndSaveAll}
                  disabled={loading || busyLabel !== null || campaigns.length === 0}
                  className={
                    needsDailyGenerate
                      ? 'btn-tone-danger btn-fx-conic btn-fx-shimmer btn-fx-combo-shimmer-breathe'
                      : ''
                  }
                >
                  <Sparkles className="h-4 w-4" />
                  <LockKeyhole className="h-3.5 w-3.5 opacity-80" />
                  {`Generar y Save ${campaigns.length} PNG${campaigns.length === 1 ? '' : 's'}`}
                </Button>
              )}
            </>
          }
        >
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 sm:hidden">
              <span className="text-[11px] font-semibold text-muted">
                {mobileCols === 2 ? 'Vista 2 cols · Toca imagen para ampliar' : 'Vista 1 col · Tamaño completo'}
              </span>
              {mobileLayoutToggle}
            </div>
            <div className="grid grid-cols-2 gap-1.5 sm:gap-2.5">
              <Button
                variant="secondary"
                onClick={() => void handleDownloadAll()}
                disabled={loading || busyLabel !== null || campaigns.length === 0}
                className="text-xs"
              >
                <Download className="h-4 w-4 text-accent" />
                Descargar todos
              </Button>
              <Button
                onClick={() => void handleShareAll()}
                disabled={loading || busyLabel !== null || campaigns.length === 0}
                className="text-xs"
              >
                <Share2 className="h-4 w-4" />
                Compartir todos
              </Button>
            </div>
          </div>
        </SectionCard>
      ) : (
        <SectionCard
          title="Publicidad y Avisos"
          icon={<ImageIcon className="h-4 w-4 shrink-0 text-accent" />}
          subtitle="Banners informativos y tasas actualizadas en vivo"
          className="shrink-0"
          actions={mobileLayoutToggle}
        >
          <div className="text-[11px] font-medium text-muted">
            <span className="hidden sm:inline">
              Toca <strong className="text-primary">+ Ampliar</strong> en cualquier banner para verlo en tamaño completo.
            </span>
            <span className="sm:hidden">
              {mobileCols === 2
                ? 'Vista en 2 columnas: toca + Ampliar en cualquier banner para verlo en grande.'
                : 'Vista en 1 columna (cambia a 2 Cols para activar + Ampliar).'}
            </span>
          </div>
        </SectionCard>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pr-0.5">
        {campaigns.length === 0 ? (
          <div className="rounded-lg border border-subtle bg-card p-6 text-center text-xs font-medium text-muted">
            {mode === 'admin'
              ? 'No hay publicidades activas para Admin. Actívalas o créalas desde el botón Gestor.'
              : 'No hay publicidades disponibles en este momento.'}
          </div>
        ) : (
          <div
            className={`grid sm:grid-cols-2 sm:gap-3 lg:grid-cols-3 ${
              mobileCols === 2 ? 'grid-cols-2 gap-1.5' : 'grid-cols-1 gap-2'
            }`}
          >
            {campaigns.map((camp) => (
              <div
                key={camp.id}
                className={`overflow-hidden rounded-lg surface-card ${
                  camp.format === '16:9' && (!isMobile || mobileCols === 1) ? 'sm:col-span-2 lg:col-span-2' : ''
                }`}
              >
                <div
                  className={`relative flex items-center justify-center bg-input ${
                    isMobile && mobileCols === 1 ? 'min-h-[140px]' : 'aspect-square'
                  }`}
                >
                  {allowZoom ? (
                    <button
                      type="button"
                      onClick={() => setZoomCampaign(camp)}
                      className="group relative flex h-full w-full cursor-pointer items-center justify-center"
                      title="Ampliar vista previa"
                    >
                      <DynamicLayerCanvasPreview
                        format={camp.format}
                        bgColor={camp.bgColor}
                        layers={camp.layers}
                        resolveImageUrl={resolveUrl}
                        dynamicContext={dynamicContext}
                        className="max-h-full max-w-full"
                      />
                      <span className="absolute right-1.5 bottom-1.5 z-20 inline-flex items-center gap-1 rounded bg-black/65 px-1.5 py-0.5 text-[10px] font-bold text-white opacity-85 transition group-hover:opacity-100 sm:right-2 sm:bottom-2 sm:px-2 sm:py-1">
                        <ZoomIn className="h-3 w-3" /> + Ampliar
                      </span>
                    </button>
                  ) : (
                    <div className="relative flex h-full w-full items-center justify-center">
                      <DynamicLayerCanvasPreview
                        format={camp.format}
                        bgColor={camp.bgColor}
                        layers={camp.layers}
                        resolveImageUrl={resolveUrl}
                        dynamicContext={dynamicContext}
                        className="max-h-full max-w-full"
                      />
                    </div>
                  )}
                </div>

                {mode === 'admin' && (
                  <div
                    className={`surface-card-footer flex gap-1.5 p-[5px] sm:flex-row sm:items-center sm:justify-between sm:p-2 ${
                      mobileCols === 2 ? 'flex-col items-stretch' : 'items-center justify-between'
                    }`}
                  >
                    <div className="min-w-0 leading-tight">
                      <div className="truncate text-sm font-bold text-primary">{camp.title}</div>
                      <div className="text-[11px] tabular-nums text-muted">
                        {camp.renderUpdatedAt && camp.renderSizeBytes
                          ? `${Math.round(camp.renderSizeBytes / 1024)} KB · ${formatDateTimeCL(camp.renderUpdatedAt)}`
                          : 'Vista en vivo · Lista para PNG'}
                      </div>
                    </div>
                    <div className="flex shrink-0 gap-1.5">
                      <IconButton
                        variant="secondary"
                        size="md"
                        disabled={busyLabel !== null}
                        onClick={() => void handleDownloadOne(camp)}
                        title="Descargar PNG"
                        aria-label={`Descargar ${camp.title}`}
                      >
                        <Download className="h-4 w-4" />
                      </IconButton>
                      <IconButton
                        variant="ghost"
                        size="md"
                        disabled={busyLabel !== null}
                        onClick={() => void handleShareOne(camp)}
                        title="Compartir"
                        aria-label={`Compartir ${camp.title}`}
                        className="bg-[#2548E8] text-white shadow-sm hover:bg-[#1C3AC2] hover:text-white dark:bg-blue-600 dark:hover:bg-blue-500"
                      >
                        <Share2 className="h-4 w-4" />
                      </IconButton>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal
        open={zoomCampaign !== null}
        onClose={() => setZoomCampaign(null)}
        fullScreenMobile
        desktopInset
        compactHeader
        icon={<ImageIcon className="h-4 w-4 shrink-0 text-accent" />}
        title={zoomCampaign?.title || 'Vista Previa'}
        maxWidthClass="max-w-3xl"
        bodyClassName="flex min-h-0 flex-1 items-center justify-center overflow-hidden p-2 sm:p-3"
      >
        {zoomCampaign && (
          <div className={AD_ZOOM_CONTAINER_CLASS[zoomCampaign.format]}>
            <DynamicLayerCanvasPreview
              format={zoomCampaign.format}
              bgColor={zoomCampaign.bgColor}
              layers={zoomCampaign.layers}
              resolveImageUrl={resolveUrl}
              dynamicContext={dynamicContext}
              className="rounded-md border border-subtle"
            />
          </div>
        )}
      </Modal>
    </div>
  );
}
