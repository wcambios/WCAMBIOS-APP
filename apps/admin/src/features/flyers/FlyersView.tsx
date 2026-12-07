import { Button, Spinner, useToast } from '@wcambios/ui';
import { Download, Image as ImageIcon, LockKeyhole, Share2, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { PinModal } from '../../components/PinModal.tsx';
import { API_BASE, adminApi } from '../../services/adminApi.ts';
import type { FlyersPayloadData } from '../../types/admin.ts';
import { generateAllSixFlyers, type GeneratedFlyerItem } from './canvasFlyerRenderer.ts';

const SLUG_ORDER = [
  { slug: 'chile', title: 'Tasa Chile' },
  { slug: 'venezuela', title: 'Tasa Venezuela' },
  { slug: 'colombia', title: 'Tasa Colombia' },
  { slug: 'peru', title: 'Tasa Perú' },
  { slug: 'recarga-venezuela', title: 'Recarga Venezuela' },
  { slug: 'a-venezuela', title: 'Publicidad a Venezuela' },
];

export function FlyersView() {
  const { showToast } = useToast();
  const [payload, setPayload] = useState<FlyersPayloadData | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [pinOpen, setPinOpen] = useState(false);
  const [pinBusy, setPinBusy] = useState(false);
  const [localFlyers, setLocalFlyers] = useState<Record<string, GeneratedFlyerItem>>({});

  const loadData = async () => {
    setLoading(true);
    try {
      const data = await adminApi.getFlyersData();
      setPayload(data);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error cargando datos de publicidad', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
    return () => {
      Object.values(localFlyers).forEach((f) => URL.revokeObjectURL(f.objectUrl));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleGenerateAndUploadAll = async () => {
    setGenerating(true);
    try {
      const fresh = await adminApi.getFlyersData();
      setPayload(fresh);
      const rendered = await generateAllSixFlyers(fresh);
      const nextMap: Record<string, GeneratedFlyerItem> = {};
      for (const item of rendered) {
        nextMap[item.slug] = item;
        await adminApi.uploadFlyerPng(item.slug, item.blob);
      }
      setLocalFlyers(nextMap);
      await loadData();
      showToast('6 publicidades PNG (1080x1080) generadas y guardadas en KV', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error generando publicidades', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const getBlobForFlyer = async (slug: string): Promise<Blob> => {
    if (localFlyers[slug]) return localFlyers[slug].blob;
    const res = await fetch(`${API_BASE}/api/public/flyers/${slug}/image`);
    if (!res.ok) throw new Error('Genera la publicidad primero');
    return res.blob();
  };

  const handleDownload = async (slug: string, title: string) => {
    try {
      const blob = await getBlobForFlyer(slug);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `WCAMBIOS-${slug}.png`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      showToast(err instanceof Error ? err.message : `No se pudo descargar ${title}`, 'error');
    }
  };

  const handleShare = async (slug: string, title: string) => {
    try {
      const blob = await getBlobForFlyer(slug);
      const file = new File([blob], `WCAMBIOS-${slug}.png`, { type: 'image/png' });
      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ title: `WCAMBIOS — ${title}`, files: [file] });
      } else {
        await handleDownload(slug, title);
        showToast('Tu navegador no soporta Share directo; PNG descargado', 'info');
      }
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        showToast('No se pudo compartir el archivo', 'error');
      }
    }
  };

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-subtle bg-card p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold text-primary">Generador Nativo de Publicidad</h2>
            <p className="text-xs text-muted">
              {payload ? `${payload.title} · ${payload.dateLabel}` : '6 diseños cuadrados 1080×1080 en Montserrat'}
            </p>
            <p className="mt-0.5 text-[11px] text-muted">
              Renderiza los 6 PNGs con las tasas publicadas actuales y los guarda en KV (requiere PIN general).
            </p>
          </div>
          <Button onClick={() => setPinOpen(true)} disabled={generating || loading}>
            <Sparkles className="h-4 w-4" />
            <LockKeyhole className="h-3.5 w-3.5 opacity-80" />
            {generating ? 'Renderizando 6 PNGs...' : 'Generar y Guardar 6 PNGs'}
          </Button>
        </div>
      </section>

      {loading ? (
        <Spinner label="Cargando tasas para flyers..." />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {SLUG_ORDER.map((item) => {
            const meta = payload?.storedMetadata?.[item.slug];
            const previewUrl =
              localFlyers[item.slug]?.objectUrl ||
              (meta ? `${API_BASE}/api/public/flyers/${item.slug}/image?v=${meta.updatedAt}` : '');

            return (
              <div key={item.slug} className="overflow-hidden rounded-2xl border border-subtle bg-card shadow-sm">
                <div className="aspect-square bg-input flex items-center justify-center">
                  {previewUrl ? (
                    <img src={previewUrl} alt={item.title} className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex flex-col items-center gap-2 p-6 text-center text-muted">
                      <ImageIcon className="h-8 w-8 opacity-40" />
                      <span className="text-xs">Presiona "Generar y Guardar"</span>
                    </div>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2 p-3">
                  <div>
                    <div className="text-sm font-bold text-primary">{item.title}</div>
                    <div className="text-[11px] text-muted">
                      {meta ? `${Math.round(meta.sizeBytes / 1024)} KB en KV` : 'Pendiente de render'}
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    <Button
                      variant="secondary"
                      onClick={() => void handleDownload(item.slug, item.title)}
                      className="px-2.5"
                      title="Descargar PNG"
                    >
                      <Download className="h-4 w-4" />
                    </Button>
                    <Button
                      onClick={() => void handleShare(item.slug, item.title)}
                      className="px-2.5"
                      title="Compartir"
                    >
                      <Share2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <PinModal
        open={pinOpen}
        onClose={() => setPinOpen(false)}
        loading={pinBusy || generating}
        title="Autorizar Publicidades"
        description="Ingresa el PIN general de 6 dígitos para generar y guardar las 6 imágenes PNG."
        onConfirm={async (pin) => {
          setPinBusy(true);
          try {
            await adminApi.verifyPin(pin);
            setPinOpen(false);
            await handleGenerateAndUploadAll();
          } catch (err) {
            showToast(err instanceof Error ? err.message : 'PIN incorrecto', 'error');
          } finally {
            setPinBusy(false);
          }
        }}
      />
    </div>
  );
}
