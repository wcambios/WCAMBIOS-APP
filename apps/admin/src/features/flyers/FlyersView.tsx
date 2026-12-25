import { formatDateTimeCL } from '@wcambios/domain';
import { Button, IconButton, LoadingOverlay, Modal, SectionCard, Spinner, triggerBlobDownload, useToast } from '@wcambios/ui';
import { Download, Image as ImageIcon, LockKeyhole, RefreshCw, Share2, Sparkles, ZoomIn } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { PinModal } from '../../components/PinModal.tsx';
import { useAdminData } from '../../context/AdminDataContext.tsx';
import { API_BASE, adminApi } from '../../services/adminApi.ts';
import type { FlyersPayloadData } from '../../types/admin.ts';
import { generateAllSixFlyers, type GeneratedFlyerItem } from './canvasFlyerRenderer.ts';

const SLUG_ORDER = [
  { slug: 'chile', title: 'Enviando desde Chile' },
  { slug: 'venezuela', title: 'Enviando desde Venezuela' },
  { slug: 'colombia', title: 'Enviando desde Colombia' },
  { slug: 'peru', title: 'Enviando desde Perú' },
  { slug: 'a-venezuela', title: 'Tasas a Venezuela' },
  { slug: 'recarga-venezuela', title: 'Recarga celular Chile a Venezuela' },
];

export function FlyersView() {
  const { refreshState } = useAdminData();
  const { showToast } = useToast();
  const [payload, setPayload] = useState<FlyersPayloadData | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [pinOpen, setPinOpen] = useState(false);
  const [pinBusy, setPinBusy] = useState(false);
  const [localFlyers, setLocalFlyers] = useState<Record<string, GeneratedFlyerItem>>({});
  const [blobCache, setBlobCache] = useState<Record<string, Blob>>({});
  const [zoomItem, setZoomItem] = useState<{ title: string; url: string } | null>(null);
  const objectUrlsRef = useRef<string[]>([]);

  const revokeUrls = useCallback(() => {
    objectUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    objectUrlsRef.current = [];
  }, []);

  const preloadStoredBlobs = useCallback(async (data: FlyersPayloadData) => {
    const entries = await Promise.all(
      SLUG_ORDER.map(async (item) => {
        const meta = data.storedMetadata?.[item.slug];
        if (!meta) return null;
        try {
          const res = await fetch(`${API_BASE}/api/public/flyers/${item.slug}/image?v=${meta.updatedAt}`);
          if (!res.ok) return null;
          return [item.slug, await res.blob()] as const;
        } catch {
          return null;
        }
      }),
    );
    const nextCache: Record<string, Blob> = {};
    for (const pair of entries) {
      if (pair) nextCache[pair[0]] = pair[1];
    }
    setBlobCache((prev) => ({ ...nextCache, ...prev }));
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const data = await adminApi.getFlyersData();
      setPayload(data);
      void preloadStoredBlobs(data);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error cargando datos de publicidad', 'error');
    } finally {
      setLoading(false);
    }
  }, [preloadStoredBlobs, showToast]);

  useEffect(() => {
    void loadData();
    return () => revokeUrls();
  }, [loadData, revokeUrls]);

  const handleGenerateAndUploadAll = async (pin: string) => {
    setGenerating(true);
    try {
      const fresh = await adminApi.getFlyersData();
      setPayload(fresh);
      const rendered = await generateAllSixFlyers(fresh);
      revokeUrls();
      const nextMap: Record<string, GeneratedFlyerItem> = {};
      const nextBlobs: Record<string, Blob> = {};
      for (const item of rendered) {
        objectUrlsRef.current.push(item.objectUrl);
        nextMap[item.slug] = item;
        nextBlobs[item.slug] = item.blob;
        await adminApi.uploadFlyerPng(item.slug, item.blob, pin);
      }
      setLocalFlyers(nextMap);
      setBlobCache(nextBlobs);
      await Promise.all([loadData(), refreshState()]);
      showToast('6 publicidades PNG (1080×1080) generadas y guardadas en KV', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error generando publicidades', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const getBlobForFlyer = async (slug: string): Promise<Blob> => {
    if (localFlyers[slug]) return localFlyers[slug].blob;
    if (blobCache[slug]) return blobCache[slug];
    const meta = payload?.storedMetadata?.[slug];
    const v = meta ? `?v=${meta.updatedAt}` : '';
    const res = await fetch(`${API_BASE}/api/public/flyers/${slug}/image${v}`);
    if (!res.ok) throw new Error('Genera la publicidad primero');
    const blob = await res.blob();
    setBlobCache((prev) => ({ ...prev, [slug]: blob }));
    return blob;
  };

  const handleDownload = async (slug: string, title: string) => {
    try {
      const blob = await getBlobForFlyer(slug);
      triggerBlobDownload(blob, `WCAMBIOS-${slug}.png`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : `No se pudo descargar ${title}`, 'error');
    }
  };

  const handleShare = async (slug: string, title: string) => {
    try {
      const blob = localFlyers[slug]?.blob || blobCache[slug] || (await getBlobForFlyer(slug));
      const file = new File([blob], `WCAMBIOS-${slug}.png`, { type: 'image/png' });
      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ title: `WCAMBIOS — ${title}`, files: [file] });
      } else {
        triggerBlobDownload(blob, `WCAMBIOS-${slug}.png`);
        showToast('Tu navegador no soporta Share directo; PNG descargado', 'info');
      }
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        showToast('No se pudo compartir el archivo', 'error');
      }
    }
  };

  const handleShareAll = async () => {
    try {
      const files: File[] = [];
      for (const item of SLUG_ORDER) {
        const blob = localFlyers[item.slug]?.blob || blobCache[item.slug];
        if (blob) {
          files.push(new File([blob], `WCAMBIOS-${item.slug}.png`, { type: 'image/png' }));
        }
      }
      if (files.length === 0) {
        showToast('Genera o recarga las publicidades primero', 'error');
        return;
      }
      if (navigator.share && navigator.canShare?.({ files })) {
        await navigator.share({ title: 'WCAMBIOS — Tasas del Día', files });
      } else {
        await handleDownloadAll();
        showToast('Tu navegador no soporta compartir múltiple; descargando todos', 'info');
      }
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        showToast('No se pudieron compartir los flyers', 'error');
      }
    }
  };

  const handleDownloadAll = async () => {
    let count = 0;
    for (const item of SLUG_ORDER) {
      try {
        const blob = await getBlobForFlyer(item.slug);
        triggerBlobDownload(blob, `WCAMBIOS-${item.slug}.png`);
        count += 1;
        await new Promise((r) => setTimeout(r, 120));
      } catch {
        // omitir faltantes
      }
    }
    if (count > 0) showToast(`${count} publicidades descargadas`, 'success');
    else showToast('No hay publicidades generadas aún', 'error');
  };

  return (
    <div className="flex h-[calc(100dvh-55px-env(safe-area-inset-top)-env(safe-area-inset-bottom))] flex-col gap-1.5 sm:h-[calc(100dvh-73px)] sm:gap-2.5">
      <SectionCard
        title="Generador Nativo de Publicidad"
        icon={<ImageIcon className="h-4 w-4 shrink-0 text-accent" />}
        actionsAlign="end"
        className="shrink-0"
        subtitle={
          <>
            <div>{payload ? `${payload.title} · ${payload.dateLabel}` : '6 diseños cuadrados 1080×1080 en Montserrat'}</div>
            <div>Renderiza los 6 PNGs con las tasas publicadas actuales y los guarda en KV (requiere PIN general).</div>
          </>
        }
        actions={
          <>
            <Button variant="secondary" onClick={() => void loadData()} disabled={loading || generating} className="text-xs">
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              Refrescar
            </Button>
            <Button onClick={() => setPinOpen(true)} disabled={generating || loading}>
              <Sparkles className="h-4 w-4" />
              <LockKeyhole className="h-3.5 w-3.5 opacity-80" />
              {generating ? 'Renderizando 6 PNGs...' : 'Generar y Guardar 6 PNGs'}
            </Button>
          </>
        }
      >
        <div className="grid grid-cols-2 gap-1.5 sm:gap-2.5">
          <Button variant="secondary" onClick={() => void handleDownloadAll()} disabled={loading || generating} className="text-xs">
            <Download className="h-4 w-4 text-accent" />
            Descargar todos
          </Button>
          <Button onClick={() => void handleShareAll()} disabled={loading || generating} className="text-xs">
            <Share2 className="h-4 w-4" />
            Compartir todos
          </Button>
        </div>
      </SectionCard>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pr-0.5">
        {loading ? (
          <Spinner label="Cargando tasas para flyers..." />
        ) : (
          <div className="grid gap-2 sm:grid-cols-2 sm:gap-3 lg:grid-cols-3">
            {SLUG_ORDER.map((item) => {
              const meta = payload?.storedMetadata?.[item.slug];
              const previewUrl =
                localFlyers[item.slug]?.objectUrl ||
                (meta ? `${API_BASE}/api/public/flyers/${item.slug}/image?v=${meta.updatedAt}` : '');
              const hasImage = Boolean(previewUrl);

              return (
                <div key={item.slug} className="overflow-hidden rounded-lg surface-card">
                  <div className="relative flex aspect-square items-center justify-center bg-input">
                    {previewUrl ? (
                      <button
                        type="button"
                        onClick={() => setZoomItem({ title: item.title, url: previewUrl })}
                        className="group relative h-full w-full cursor-pointer"
                        title="Ampliar vista previa"
                      >
                        <img src={previewUrl} alt={item.title} className="h-full w-full object-contain" />
                        <span className="absolute right-2 bottom-2 inline-flex items-center gap-1 rounded bg-black/60 px-2 py-1 text-[10px] font-bold text-white opacity-80 transition group-hover:opacity-100">
                          <ZoomIn className="h-3 w-3" /> Ampliar
                        </span>
                      </button>
                    ) : (
                      <div className="flex flex-col items-center gap-2 p-6 text-center text-muted">
                        <ImageIcon className="h-8 w-8 opacity-40" />
                        <span className="text-xs">Presiona "Generar y Guardar"</span>
                      </div>
                    )}
                  </div>

                  <div className="surface-card-footer flex items-center justify-between gap-2 p-[5px] sm:p-2">
                    <div className="min-w-0 leading-tight">
                      <div className="truncate text-sm font-bold text-primary">{item.title}</div>
                      <div className="text-[11px] tabular-nums text-muted">
                        {meta
                          ? `${Math.round(meta.sizeBytes / 1024)} KB · ${formatDateTimeCL(meta.updatedAt)}`
                          : 'Pendiente de render'}
                      </div>
                    </div>
                    <div className="flex shrink-0 gap-1.5">
                      <IconButton
                        variant="secondary"
                        size="md"
                        disabled={!hasImage}
                        onClick={() => void handleDownload(item.slug, item.title)}
                        title="Descargar PNG"
                        aria-label={`Descargar ${item.title}`}
                      >
                        <Download className="h-4 w-4" />
                      </IconButton>
                      <IconButton
                        variant="ghost"
                        size="md"
                        disabled={!hasImage}
                        onClick={() => void handleShare(item.slug, item.title)}
                        title="Compartir"
                        aria-label={`Compartir ${item.title}`}
                        className="bg-[#2548E8] text-white shadow-sm hover:bg-[#1C3AC2] hover:text-white dark:bg-blue-600 dark:hover:bg-blue-500"
                      >
                        <Share2 className="h-4 w-4" />
                      </IconButton>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <Modal open={zoomItem !== null} onClose={() => setZoomItem(null)} title={zoomItem?.title || 'Vista Previa'} maxWidthClass="max-w-xl">
        {zoomItem && (
          <img src={zoomItem.url} alt={zoomItem.title} className="w-full rounded-md object-contain" />
        )}
      </Modal>

      <PinModal
        open={pinOpen}
        onClose={() => {
          if (!pinBusy && !generating) setPinOpen(false);
        }}
        loading={pinBusy || generating}
        loadingLabel="Verificando PIN..."
        icon={<Sparkles className="h-4 w-4 shrink-0 text-accent" />}
        title="Autorizar Publicidades"
        description="Ingresa el PIN general de 6 dígitos para generar y guardar las 6 imágenes PNG."
        onConfirm={async (pin) => {
          setPinBusy(true);
          try {
            await adminApi.verifyPin(pin);
            setPinOpen(false);
            await handleGenerateAndUploadAll(pin);
          } catch (err) {
            showToast(err instanceof Error ? err.message : 'PIN incorrecto', 'error');
          } finally {
            setPinBusy(false);
          }
        }}
      />

      <LoadingOverlay
        open={(generating && !pinOpen) || (loading && payload !== null)}
        label={generating ? 'Generando y guardando 6 flyers PNG...' : 'Actualizando flyers clásicos...'}
      />
    </div>
  );
}
