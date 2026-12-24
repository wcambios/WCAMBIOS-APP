import type { CreativeGrid } from '@wcambios/domain';
import { Button, SectionCard, SubCard, useBrandLogoUrl, useToast } from '@wcambios/ui';
import { ImagePlus, LockKeyhole, RotateCcw, Save, Settings } from 'lucide-react';
import { useRef, useState, type ChangeEvent } from 'react';
import { PinModal } from '../../components/PinModal.tsx';
import { useAdminData } from '../../context/AdminDataContext.tsx';
import { adminApi } from '../../services/adminApi.ts';
import { renderCroppedSquareLogo } from './imagePrep.ts';
import { MagneticCanvasEditor, type MagneticTransform } from './MagneticCanvasEditor.tsx';
import { SplashConfigCard } from './SplashConfigCard.tsx';

type LogoPinAction = 'save' | 'reset' | null;

const DEFAULT_LOGO_CROP: MagneticTransform = { x: 50, y: 50, scale: 100, rotation: 0 };

export function ConfigSettingsView() {
  const { brandLogoUpdatedAt, setBrandLogoUpdatedAt } = useAdminData();
  const { showToast } = useToast();
  const { src: currentLogoSrc, handleError: handleLogoError } = useBrandLogoUrl();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [sourcePreviewUrl, setSourcePreviewUrl] = useState<string | null>(null);
  const [sourceRatio, setSourceRatio] = useState<{ wPct: number; hPct: number }>({ wPct: 90, hPct: 90 });
  const [crop, setCrop] = useState<MagneticTransform>(DEFAULT_LOGO_CROP);
  const [grid, setGrid] = useState<CreativeGrid>({ vertical: 3, horizontal: 3 });
  const [pinAction, setPinAction] = useState<LogoPinAction>(null);
  const [busy, setBusy] = useState(false);

  const editorImageUrl = sourcePreviewUrl || currentLogoSrc;

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Selecciona un archivo de imagen PNG, WebP o JPG', 'error');
      return;
    }
    const nextUrl = URL.createObjectURL(file);
    const probe = new Image();
    probe.onload = () => {
      const containScale = Math.min(1 / probe.naturalWidth, 1 / probe.naturalHeight);
      setSourceRatio({
        wPct: Math.round(probe.naturalWidth * containScale * 100),
        hPct: Math.round(probe.naturalHeight * containScale * 100),
      });
      if (sourcePreviewUrl) URL.revokeObjectURL(sourcePreviewUrl);
      setSourcePreviewUrl(nextUrl);
      setCrop(DEFAULT_LOGO_CROP);
      showToast('Ajusta la posición y el tamaño del logo dentro del cuadro', 'info');
    };
    probe.onerror = () => {
      URL.revokeObjectURL(nextUrl);
      showToast('No se pudo cargar la imagen seleccionada', 'error');
    };
    probe.src = nextUrl;
  };

  const clearSelectedSource = () => {
    if (sourcePreviewUrl) URL.revokeObjectURL(sourcePreviewUrl);
    setSourcePreviewUrl(null);
    setCrop(DEFAULT_LOGO_CROP);
  };

  const hasCropChanges =
    sourcePreviewUrl !== null ||
    crop.x !== DEFAULT_LOGO_CROP.x ||
    crop.y !== DEFAULT_LOGO_CROP.y ||
    crop.scale !== DEFAULT_LOGO_CROP.scale ||
    crop.rotation !== DEFAULT_LOGO_CROP.rotation;

  const handlePinConfirm = async (pin: string) => {
    if (!pinAction) return;
    setBusy(true);
    try {
      if (pinAction === 'save') {
        const rendered = await renderCroppedSquareLogo(editorImageUrl, crop);
        try {
          const res = await adminApi.uploadBrandLogo(rendered.blob, pin);
          setBrandLogoUpdatedAt(res.brandLogoUpdatedAt);
          clearSelectedSource();
          showToast(`Logo actualizado en KV (${rendered.sizeKb} KB · 256×256)`, 'success');
        } finally {
          URL.revokeObjectURL(rendered.previewUrl);
        }
      } else if (pinAction === 'reset') {
        await adminApi.resetBrandLogo(pin);
        clearSelectedSource();
        setBrandLogoUpdatedAt(0);
        showToast('Logo original restaurado correctamente', 'success');
      }
      setPinAction(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error guardando configuración de logo', 'error');
    } finally {
      setBusy(false);
    }
  };

  const renderTransformedPreview = (sizeClass: string) => (
    <div className={`relative overflow-hidden ${sizeClass}`}>
      <img
        src={editorImageUrl}
        alt="Vista previa logo"
        draggable={false}
        onError={handleLogoError}
        style={{
          left: `${crop.x}%`,
          top: `${crop.y}%`,
          width: `${crop.scale}%`,
          height: `${crop.scale}%`,
          transform: `translate(-50%, -50%) rotate(${crop.rotation}deg)`,
        }}
        className="pointer-events-none absolute max-w-none object-contain"
      />
    </div>
  );

  return (
    <div className="flex h-[calc(100dvh-55px-env(safe-area-inset-top)-env(safe-area-inset-bottom))] flex-col sm:h-[calc(100dvh-73px)]">
      <SectionCard
        title="Configuración General"
        icon={<Settings className="h-4 w-4 shrink-0 text-accent" />}
        subtitle="Administra el logo de interfaz y la pantalla de carga (Splash Móvil y PC)."
        scrollableBody
      >
        <div className="space-y-2">
          <SubCard
            headerLeft={
              <div className="leading-tight">
                <div className="text-sm font-extrabold text-primary">Logo Visible en UI</div>
                <div className="text-[11px] text-muted">
                  Aplica en Cabecera, Login, Menú Rápido y Spinner (
                  {brandLogoUpdatedAt > 0 ? 'Personalizado en KV' : 'Original de fábrica'}).
                </div>
              </div>
            }
            headerRight={
              <span className="rounded bg-accent-soft px-2 py-0.5 text-[10px] font-bold text-accent">
                {sourcePreviewUrl ? 'Listo para guardar' : brandLogoUpdatedAt > 0 ? 'KV Activo' : 'Base'}
              </span>
            }
            footer={
              <div className="grid w-full grid-cols-2 gap-1.5 sm:flex sm:justify-end">
                <Button
                  variant="secondary"
                  disabled={busy || (brandLogoUpdatedAt === 0 && !hasCropChanges)}
                  onClick={() => {
                    if (brandLogoUpdatedAt === 0 && hasCropChanges) {
                      clearSelectedSource();
                      return;
                    }
                    setPinAction('reset');
                  }}
                  className="text-xs"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Restaurar Original</span>
                </Button>
                <Button
                  disabled={busy || !hasCropChanges}
                  onClick={() => setPinAction('save')}
                  className="text-xs"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>Guardar Logo en KV</span>
                  <LockKeyhole className="h-3 w-3 opacity-80" />
                </Button>
              </div>
            }
          >
            <div className="space-y-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/webp,image/jpeg"
                onChange={handleFileChange}
                className="hidden"
              />

              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] leading-tight text-muted">
                  Mueve y agranda la imagen en el cuadro para elegir el encuadre exacto del logo (256×256 WebP).
                </p>
                <Button variant="secondary" onClick={() => fileInputRef.current?.click()} className="text-xs">
                  <ImagePlus className="h-4 w-4 text-accent" />
                  <span>Seleccionar Imagen</span>
                </Button>
              </div>

              <MagneticCanvasEditor
                aspectClass="aspect-square"
                containerClassName="max-w-[200px]"
                grid={grid}
                onChangeGrid={setGrid}
                value={crop}
                defaultValue={DEFAULT_LOGO_CROP}
                minScale={1}
                maxScale={400}
                scaleLabel="Zoom Logo"
                elementWidthPct={(sourceRatio.wPct * crop.scale) / 100}
                elementHeightPct={(sourceRatio.hPct * crop.scale) / 100}
                onChange={setCrop}
              >
                <img
                  src={editorImageUrl}
                  alt="Encuadre de logo"
                  draggable={false}
                  onError={handleLogoError}
                  style={{
                    left: `${crop.x}%`,
                    top: `${crop.y}%`,
                    width: `${crop.scale}%`,
                    height: `${crop.scale}%`,
                    transform: `translate(-50%, -50%) rotate(${crop.rotation}deg)`,
                  }}
                  className="pointer-events-none absolute max-w-none object-contain"
                />
              </MagneticCanvasEditor>

              <div className="grid grid-cols-3 gap-1.5 sm:gap-2.5">
                <div className="flex flex-col items-center justify-center gap-1 rounded border border-subtle bg-[#FFFFFF] p-2 text-center">
                  {renderTransformedPreview('h-12 w-12 rounded')}
                  <span className="text-[10px] font-semibold text-slate-600">Fondo Claro</span>
                </div>
                <div className="flex flex-col items-center justify-center gap-1 rounded border border-subtle bg-[#0B0F17] p-2 text-center">
                  {renderTransformedPreview('h-12 w-12 rounded')}
                  <span className="text-[10px] font-semibold text-slate-300">Fondo Oscuro</span>
                </div>
                <div className="flex flex-col items-center justify-center gap-1 rounded border border-subtle bg-input p-2 text-center">
                  <div className="relative flex h-12 w-12 items-center justify-center">
                    <div className="wc-spinner-ring absolute inset-0" />
                    {renderTransformedPreview('h-8 w-8 rounded')}
                  </div>
                  <span className="text-[10px] font-semibold text-muted">En Spinner</span>
                </div>
              </div>
            </div>
          </SubCard>

          <SplashConfigCard />
        </div>
      </SectionCard>

      <PinModal
        open={pinAction !== null}
        onClose={() => {
          if (!busy) setPinAction(null);
        }}
        loading={busy}
        loadingLabel={
          pinAction === 'reset' ? 'Restaurando logo original...' : 'Guardando nuevo logo en KV...'
        }
        icon={<Settings className="h-4 w-4 shrink-0 text-accent" />}
        title={pinAction === 'reset' ? 'Restaurar Logo Original' : 'Guardar Logo en KV'}
        description={
          pinAction === 'reset'
            ? 'Ingresa el PIN general de 6 dígitos para restaurar el logo original de fábrica.'
            : 'Ingresa el PIN general de 6 dígitos para publicar el encuadre actual del logo en Admin y Cliente.'
        }
        onConfirm={handlePinConfirm}
      />
    </div>
  );
}
