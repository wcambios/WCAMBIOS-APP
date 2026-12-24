import {
  resolveDynamicTemplate,
  type AdCampaignFormat,
  type CreativeGrid,
  type CreativeImageLayer,
  type CreativeLayer,
  type CreativeTextLayer,
  type DynamicAdsContext,
} from '@wcambios/domain';
import {
  Button,
  ColorPicker,
  DynamicLayerCanvasPreview,
  Textarea,
  useToast,
  type ResizeHandleId,
} from '@wcambios/ui';
import { Layers, Magnet, Palette, Plus, Type } from 'lucide-react';
import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { optimizeContainedImage, type PreparedImageAsset } from '../settings/imagePrep.ts';
import {
  MagneticCanvasEditor,
  type MagneticTransform,
  type StudioHistoryActions,
  type StudioTabItem,
} from '../settings/MagneticCanvasEditor.tsx';
import { AddLayerChoiceModal } from './AddLayerChoiceModal.tsx';
import { LayerCard } from './LayerCard.tsx';
import { TextLayerModal } from './TextLayerModal.tsx';
import { TextLayerStylePanel } from './TextLayerStylePanel.tsx';

const FORMAT_META_STACKED: Record<AdCampaignFormat, { aspectClass: string; containerClass: string }> = {
  '9:16': { aspectClass: 'aspect-[9/16]', containerClass: 'w-full md:max-w-[380px]' },
  '16:9': { aspectClass: 'aspect-video', containerClass: 'w-full md:max-w-2xl' },
  '1:1': { aspectClass: 'aspect-square', containerClass: 'w-full md:max-w-[440px]' },
};

const FORMAT_META_THREE_COL: Record<AdCampaignFormat, { aspectClass: string; containerClass: string }> = {
  '9:16': { aspectClass: 'aspect-[9/16]', containerClass: 'max-w-[min(380px,43dvh)]' },
  '16:9': { aspectClass: 'aspect-video', containerClass: 'max-w-[min(780px,100%)]' },
  '1:1': { aspectClass: 'aspect-square', containerClass: 'max-w-[min(560px,74dvh)]' },
};

type StudioTabKey = 'layers' | 'transform' | 'typography' | 'colors';

interface CreativeLayerStudioProps {
  format: AdCampaignFormat;
  bgColor: string;
  grid: CreativeGrid;
  layers: CreativeLayer[];
  dynamicContext?: DynamicAdsContext;
  layoutMode?: 'stacked' | 'three-column';
  stackedFixedViewport?: boolean;
  leftHeaderSlot?: ReactNode;
  rightHeaderSlot?: ReactNode;
  expandToggleSlot?: ReactNode;
  historyActions?: StudioHistoryActions;
  resolveImageUrl: (assetKey: string, updatedAt: number, layerId?: string) => string;
  onChangeBgColor: (color: string) => void;
  onChangeGrid: (grid: CreativeGrid) => void;
  onChangeLayers: (next: CreativeLayer[]) => void;
  onStageLocalAsset: (layerId: string, asset: PreparedImageAsset) => void;
}

/**
 * Componente maestro reutilizable entre Splash (Móvil/PC) y Gestor de Publicidad.
 * Soporta layout estándar (Splash / Móvil) y layout 3 columnas fullscreen en PC.
 */
export function CreativeLayerStudio({
  format,
  bgColor,
  grid,
  layers,
  dynamicContext,
  layoutMode = 'stacked',
  stackedFixedViewport = false,
  leftHeaderSlot,
  rightHeaderSlot,
  expandToggleSlot,
  historyActions,
  resolveImageUrl,
  onChangeBgColor,
  onChangeGrid,
  onChangeLayers,
  onStageLocalAsset,
}: CreativeLayerStudioProps) {
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const replaceLayerIdRef = useRef<string | null>(null);
  const layersListRef = useRef<HTMLDivElement | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const latestLayersRef = useRef(layers);
  latestLayersRef.current = layers;

  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true,
  );
  const [selectedId, setSelectedId] = useState<string | null>(layers[0]?.id || null);
  const [activeTab, setActiveTab] = useState<StudioTabKey>(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? 'layers' : 'transform',
  );
  const [draggingLayerId, setDraggingLayerId] = useState<string | null>(null);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [textModalState, setTextModalState] = useState<{ open: boolean; editing: CreativeTextLayer | null }>({
    open: false,
    editing: null,
  });

  useEffect(() => {
    const onResize = () => setIsDesktop(window.innerWidth >= 768);
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      if (holdTimerRef.current !== null) {
        window.clearTimeout(holdTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (isDesktop && activeTab === 'layers') {
      setActiveTab('transform');
    }
  }, [isDesktop, activeTab]);

  useEffect(() => {
    if (layers.length === 0) {
      setSelectedId(null);
    } else if (!selectedId || !layers.some((l) => l.id === selectedId)) {
      setSelectedId(layers[0].id);
    }
  }, [layers, selectedId]);

  const activeLayer = layers.find((l) => l.id === selectedId) || null;

  const openFilePicker = (replaceLayerId: string | null) => {
    replaceLayerIdRef.current = replaceLayerId;
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Selecciona una imagen PNG, WebP o JPG', 'error');
      return;
    }

    try {
      const prepared = await optimizeContainedImage(file, 1920, 1920, 0.92);
      const targetReplaceId = replaceLayerIdRef.current;
      replaceLayerIdRef.current = null;

      if (targetReplaceId) {
        onStageLocalAsset(targetReplaceId, prepared);
        onChangeLayers(
          layers.map((l) =>
            l.id === targetReplaceId && l.type === 'image'
              ? {
                  ...l,
                  name: file.name.replace(/\.[^.]+$/, '').slice(0, 40) || l.name,
                  naturalWidth: prepared.width,
                  naturalHeight: prepared.height,
                  updatedAt: Date.now(),
                }
              : l,
          ),
        );
        setSelectedId(targetReplaceId);
        showToast(`Imagen reemplazada (${prepared.width}×${prepared.height})`, 'info');
        return;
      }

      const id = `img-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const ratio = prepared.width / prepared.height;
      const defaultScale = format === '16:9' && ratio < 1.2 ? 36 : format === '9:16' && ratio > 0.85 ? 60 : 100;

      const newLayer: CreativeImageLayer = {
        id,
        type: 'image',
        name: file.name.replace(/\.[^.]+$/, '').slice(0, 40) || 'Imagen',
        assetKey: '',
        updatedAt: Date.now(),
        naturalWidth: prepared.width,
        naturalHeight: prepared.height,
        x: 50,
        y: 50,
        scale: defaultScale,
        rotation: 0,
        opacity: 100,
        visible: true,
      };
      onStageLocalAsset(id, prepared);
      onChangeLayers([newLayer, ...layers]);
      setSelectedId(id);
      showToast(`Imagen agregada como capa superior (${prepared.width}×${prepared.height})`, 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'No se pudo procesar la imagen', 'error');
    }
  };

  const handleSaveTextLayer = (nextTextLayer: CreativeTextLayer) => {
    const exists = layers.some((l) => l.id === nextTextLayer.id);
    if (exists) {
      onChangeLayers(layers.map((l) => (l.id === nextTextLayer.id ? nextTextLayer : l)));
    } else {
      onChangeLayers([nextTextLayer, ...layers]);
    }
    setSelectedId(nextTextLayer.id);
  };

  // Reordenamiento por clic sostenido (~160ms) sobre cualquier parte de la tarjeta (PC y móvil sin mover la vista)
  const reorderStateRef = useRef<{
    layerId: string;
    startX: number;
    startY: number;
    engaged: boolean;
    cleanupFn: (() => void) | null;
  } | null>(null);

  const latestOnChangeLayersRef = useRef(onChangeLayers);
  latestOnChangeLayersRef.current = onChangeLayers;

  const updateOrderByClientY = (layerId: string, clientY: number) => {
    const container = layersListRef.current;
    if (!container) return;
    const cards = Array.from(container.querySelectorAll<HTMLElement>('[data-layer-card-id]'));
    const currentList = latestLayersRef.current;
    const fromIdx = currentList.findIndex((l) => l.id === layerId);
    if (fromIdx < 0 || cards.length === 0) return;

    let targetIdx = fromIdx;
    const firstRect = cards[0]!.getBoundingClientRect();
    const lastRect = cards[cards.length - 1]!.getBoundingClientRect();
    if (clientY <= firstRect.top + 4) {
      targetIdx = 0;
    } else if (clientY >= lastRect.bottom - 4) {
      targetIdx = currentList.length - 1;
    } else {
      for (const el of cards) {
        const r = el.getBoundingClientRect();
        if (clientY < r.top || clientY > r.bottom) continue;
        const cardIdx = Number(el.dataset.layerCardIndex);
        if (!Number.isFinite(cardIdx) || cardIdx === fromIdx) continue;
        // Histéresis alrededor del centro vertical de la tarjeta destino para evitar oscilaciones
        const thresholdY = cardIdx < fromIdx ? r.top + r.height * 0.48 : r.top + r.height * 0.52;
        const crossed = cardIdx < fromIdx ? clientY <= thresholdY : clientY >= thresholdY;
        if (crossed) {
          targetIdx = cardIdx;
          break;
        }
      }
    }

    if (targetIdx !== fromIdx) {
      const copy = [...currentList];
      const [moved] = copy.splice(fromIdx, 1);
      if (moved) {
        copy.splice(targetIdx, 0, moved);
        latestLayersRef.current = copy;
        latestOnChangeLayersRef.current(copy);
      }
    }
  };

  // Listener no pasivo permanente sobre la lista de capas para frenar el scroll táctil al activarse el arrastre
  useEffect(() => {
    const container = layersListRef.current;
    if (!container) return;
    const onNativeTouchMove = (te: TouchEvent) => {
      const st = reorderStateRef.current;
      if (!st) return;
      const t = te.touches[0];
      if (!t) return;
      if (!st.engaged) {
        if (Math.hypot(t.clientX - st.startX, t.clientY - st.startY) > 12) {
          st.cleanupFn?.();
        }
        return;
      }
      if (te.cancelable) te.preventDefault();
      updateOrderByClientY(st.layerId, t.clientY);
    };
    container.addEventListener('touchmove', onNativeTouchMove, { passive: false });
    return () => {
      container.removeEventListener('touchmove', onNativeTouchMove);
      reorderStateRef.current?.cleanupFn?.();
    };
  }, []);

  const handleLayerReorderPointerDown = (e: ReactPointerEvent<HTMLDivElement>, layerId: string) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.pointerType === 'mouse') {
      e.preventDefault();
    }
    reorderStateRef.current?.cleanupFn?.();

    const state = {
      layerId,
      startX: e.clientX,
      startY: e.clientY,
      engaged: false,
      cleanupFn: null as (() => void) | null,
    };
    reorderStateRef.current = state;

    const cleanup = () => {
      if (holdTimerRef.current !== null) {
        window.clearTimeout(holdTimerRef.current);
        holdTimerRef.current = null;
      }
      if (reorderStateRef.current === state) {
        reorderStateRef.current = null;
      }
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onEnd);
      window.removeEventListener('touchend', onEnd);
      window.removeEventListener('touchcancel', onEnd);
      setDraggingLayerId(null);
    };
    state.cleanupFn = cleanup;

    const onMove = (moveE: PointerEvent) => {
      if (!state.engaged) {
        if (Math.hypot(moveE.clientX - state.startX, moveE.clientY - state.startY) > 12) {
          cleanup();
        }
        return;
      }
      if (moveE.cancelable) moveE.preventDefault();
      updateOrderByClientY(layerId, moveE.clientY);
    };

    const onEnd = () => {
      cleanup();
    };

    holdTimerRef.current = window.setTimeout(() => {
      holdTimerRef.current = null;
      state.engaged = true;
      setDraggingLayerId(layerId);
      setSelectedId(layerId);
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(15);
      }
    }, 160);

    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onEnd);
    window.addEventListener('pointercancel', onEnd);
    window.addEventListener('touchend', onEnd);
    window.addEventListener('touchcancel', onEnd);
  };

  // Arrastre de los 8 tiradores del cuadro de selección:
  // - Textos en tiradores laterales (e/w): ajustan Ancho Máx sin deformar escala.
  // - Esquinas/verticales de texto e imágenes (8 tiradores): escalan proporcionalmente (1..400).
  const handleResizeHandlePointerDown = (
    e: ReactPointerEvent<HTMLButtonElement>,
    layerId: string,
    handle: ResizeHandleId,
  ) => {
    e.preventDefault();
    setSelectedId(layerId);
    const startLayer = latestLayersRef.current.find((l) => l.id === layerId);
    const layerEl = e.currentTarget.closest('[data-layer-id]') as HTMLElement | null;
    const canvasEl = layerEl?.parentElement;
    if (!startLayer || !layerEl || !canvasEl) return;

    const canvasRect = canvasEl.getBoundingClientRect();
    if (canvasRect.width <= 0 || canvasRect.height <= 0) return;

    const cx = canvasRect.left + (startLayer.x / 100) * canvasRect.width;
    const cy = canvasRect.top + (startLayer.y / 100) * canvasRect.height;
    const rad = (startLayer.rotation * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const toLocal = (px: number, py: number) => ({
      lx: (px - cx) * cos + (py - cy) * sin,
      ly: -(px - cx) * sin + (py - cy) * cos,
    });

    const startLocal = toLocal(e.clientX, e.clientY);
    const isTextWidthHandle = startLayer.type === 'text' && (handle === 'e' || handle === 'w');

    const onMove = (moveE: PointerEvent) => {
      moveE.preventDefault();
      const curLocal = toLocal(moveE.clientX, moveE.clientY);
      if (isTextWidthHandle && startLayer.type === 'text') {
        const sideX = handle === 'e' ? 1 : -1;
        const deltaLocalX = (curLocal.lx - startLocal.lx) * sideX;
        const basePx = Math.max(20, canvasRect.width * (startLayer.scale / 100));
        const deltaWidthPct = ((deltaLocalX * 2) / basePx) * 100;
        const nextMaxWidth = Math.max(
          15,
          Math.min(100, Math.round(startLayer.maxWidthPct + deltaWidthPct)),
        );
        const nextLayers = latestLayersRef.current.map((l) =>
          l.id === layerId && l.type === 'text' ? { ...l, maxWidthPct: nextMaxWidth } : l,
        );
        latestLayersRef.current = nextLayers;
        onChangeLayers(nextLayers);
        return;
      }

      const signX = handle.includes('w') ? -1 : handle.includes('e') ? 1 : 0;
      const signY = handle.includes('n') ? -1 : handle.includes('s') ? 1 : 0;
      const d0 = startLocal.lx * signX + startLocal.ly * signY;
      const d1 = curLocal.lx * signX + curLocal.ly * signY;
      const denom = Math.max(20, Math.abs(d0));
      const ratio = Math.max(0.02, 1 + (d1 - d0) / denom);
      const nextScale = Math.max(1, Math.min(400, Math.round(startLayer.scale * ratio)));
      const nextLayers = latestLayersRef.current.map((l) =>
        l.id === layerId ? { ...l, scale: nextScale } : l,
      );
      latestLayersRef.current = nextLayers;
      onChangeLayers(nextLayers);
    };

    const onEnd = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onEnd);
    };

    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onEnd);
    window.addEventListener('pointercancel', onEnd);
  };

  const updateActiveTransform = (next: MagneticTransform) => {
    if (!activeLayer) return;
    const nextLayers = latestLayersRef.current.map((l) =>
      l.id === activeLayer.id
        ? { ...l, x: next.x, y: next.y, scale: next.scale, rotation: next.rotation }
        : l,
    );
    latestLayersRef.current = nextLayers;
    onChangeLayers(nextLayers);
  };

  const updateLayerTransformById = (layerId: string, next: MagneticTransform) => {
    const nextLayers = latestLayersRef.current.map((l) =>
      l.id === layerId
        ? { ...l, x: next.x, y: next.y, scale: next.scale, rotation: next.rotation }
        : l,
    );
    latestLayersRef.current = nextLayers;
    onChangeLayers(nextLayers);
  };

  const updateActiveTextLayer = (patch: Partial<CreativeTextLayer>) => {
    if (!activeLayer || activeLayer.type !== 'text') return;
    const nextLayers = latestLayersRef.current.map((l) =>
      l.id === activeLayer.id && l.type === 'text' ? { ...l, ...patch } : l,
    );
    latestLayersRef.current = nextLayers;
    onChangeLayers(nextLayers);
  };

  const formatRatio = format === '16:9' ? 16 / 9 : format === '9:16' ? 9 / 16 : 1;
  const quickStaticTextSlot =
    activeLayer?.type === 'text' && !activeLayer.text.includes('{{') ? (
      <div className="space-y-1 rounded border border-subtle bg-input p-2">
        <div className="text-[10px] font-bold tracking-wider text-muted uppercase">
          Edición Rápida de Texto
        </div>
        <Textarea
          rows={2}
          value={activeLayer.text}
          onChange={(e) => {
            const val = e.target.value;
            const shortName = val.replace(/\s+/g, ' ').trim().slice(0, 40) || 'Texto';
            updateActiveTextLayer({ text: val, name: shortName });
          }}
          onClear={() => updateActiveTextLayer({ text: '', name: 'Texto' })}
          placeholder="Edita el texto aquí directamente..."
          className="text-xs leading-snug"
        />
      </div>
    ) : null;

  const textEmptyHint = (
    <div className="rounded border border-dashed border-subtle bg-input/40 p-4 text-center text-xs text-muted">
      {activeLayer
        ? 'La capa seleccionada es una imagen. Cambia a Imán/Escala o selecciona una capa de texto.'
        : 'Agrega o selecciona una capa de texto para ajustar estas opciones.'}
    </div>
  );

  const typographyTabContent =
    activeLayer?.type === 'text' ? (
      <TextLayerStylePanel
        layer={activeLayer}
        canvasBgColor={bgColor}
        section="typography"
        onChangeLayer={updateActiveTextLayer}
      />
    ) : (
      textEmptyHint
    );

  const colorsTabContent =
    activeLayer?.type === 'text' ? (
      <TextLayerStylePanel
        layer={activeLayer}
        canvasBgColor={bgColor}
        section="colors"
        onChangeLayer={updateActiveTextLayer}
      />
    ) : (
      textEmptyHint
    );

  const formatCfg =
    layoutMode === 'three-column' ? FORMAT_META_THREE_COL[format] : FORMAT_META_STACKED[format];

  const layersPanelContent = (
    <>
      {leftHeaderSlot}
      <div className="flex items-center justify-between gap-2">
        <div className="leading-tight">
          <div className="text-xs font-extrabold text-primary">Capas ({layers.length})</div>
          <div className="text-[10px] text-muted">Mantén pulsado para mover · Arriba = frente</div>
        </div>

        <div className="flex items-center gap-1.5">
          <ColorPicker
            compact
            variant="button"
            inlineLabel="Fondo"
            showText={false}
            ariaLabel="Color de fondo del lienzo"
            value={bgColor}
            onChange={onChangeBgColor}
            onEmpty={() => onChangeBgColor('#06154F')}
            emptyTitle="Restaurar azul corporativo (#06154F)"
          />
          <Button
            onClick={() => setAddModalOpen(true)}
            className="min-h-[34px] px-2.5 text-xs"
            title="Agregar imagen o texto"
          >
            <Plus className="h-4 w-4" />
            <span>Agregar</span>
          </Button>
        </div>
      </div>

      <div
        ref={layersListRef}
        className={`space-y-1.5 ${
          layoutMode === 'three-column'
            ? 'min-h-0 flex-1 overflow-y-auto px-2 py-1'
            : !isDesktop
              ? 'px-1 py-1'
              : 'max-h-[420px] overflow-y-auto px-2 py-1'
        }`}
      >
        {layers.length === 0 ? (
          <div className="rounded border border-dashed border-subtle p-4 text-center text-[11px] text-muted">
            Presiona <strong>+ Agregar</strong> para añadir imágenes o textos.
          </div>
        ) : (
          layers.map((layer, idx) => (
            <LayerCard
              key={layer.id}
              layer={layer}
              index={idx}
              selected={layer.id === selectedId}
              isDragSource={draggingLayerId === layer.id}
              isReorderModeActive={draggingLayerId !== null}
              previewImageUrl={
                layer.type === 'image' ? resolveImageUrl(layer.assetKey, layer.updatedAt, layer.id) : undefined
              }
              resolvedPreviewText={
                layer.type === 'text' && dynamicContext
                  ? resolveDynamicTemplate(layer.text, dynamicContext)
                  : undefined
              }
              onSelect={() => setSelectedId(layer.id)}
              onReorderPointerDown={(e) => handleLayerReorderPointerDown(e, layer.id)}
              onToggleVisible={() =>
                onChangeLayers(layers.map((l) => (l.id === layer.id ? { ...l, visible: !l.visible } : l)))
              }
              onEdit={() => {
                if (layer.type === 'image') openFilePicker(layer.id);
                else setTextModalState({ open: true, editing: layer });
              }}
              onDelete={() => onChangeLayers(layers.filter((l) => l.id !== layer.id))}
            />
          ))
        )}
      </div>
    </>
  );

  const canvasPreviewNode = (
    <DynamicLayerCanvasPreview
      format={format}
      bgColor={bgColor}
      layers={layers}
      resolveImageUrl={resolveImageUrl}
      dynamicContext={dynamicContext}
      selectedLayerId={selectedId}
      interactive
      onResizeHandlePointerDown={handleResizeHandlePointerDown}
      fillContainer
    />
  );

  const editorLayerSummaries = layers.map((l) => ({
    id: l.id,
    x: l.x,
    y: l.y,
    scale: l.scale,
    rotation: l.rotation,
  }));

  const desktopTabs: StudioTabItem[] = [
    { id: 'transform', label: 'Imán / Escala', icon: <Magnet className="h-3.5 w-3.5 shrink-0" /> },
    { id: 'typography', label: 'Tipografía', icon: <Type className="h-3.5 w-3.5 shrink-0" />, content: typographyTabContent },
    { id: 'colors', label: 'Colores', icon: <Palette className="h-3.5 w-3.5 shrink-0" />, content: colorsTabContent },
  ];

  const mobileTabs: StudioTabItem[] = [
    {
      id: 'layers',
      label: `Capas (${layers.length})`,
      icon: <Layers className="h-3.5 w-3.5 shrink-0" />,
      content: <div className="space-y-2">{layersPanelContent}</div>,
    },
    ...desktopTabs,
  ];

  const resolvedTabs = isDesktop ? desktopTabs : mobileTabs;

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/webp,image/jpeg"
        onChange={(e) => void handleFileChange(e)}
        className="hidden"
      />

      {layoutMode === 'three-column' ? (
        <MagneticCanvasEditor
          aspectClass={formatCfg.aspectClass}
          formatRatio={formatRatio}
          containerClassName={formatCfg.containerClass}
          grid={grid}
          onChangeGrid={onChangeGrid}
          selectedLayerId={selectedId}
          disabled={!activeLayer}
          layoutMode="three-column"
          leftColumnSlot={layersPanelContent}
          rightColumnHeaderSlot={rightHeaderSlot}
          expandToggleSlot={expandToggleSlot}
          historyActions={historyActions}
          controlsTopSlot={quickStaticTextSlot}
          tabs={desktopTabs}
          activeTabId={activeTab === 'layers' ? 'transform' : activeTab}
          onChangeTab={(id) => setActiveTab(id as StudioTabKey)}
          layers={editorLayerSummaries}
          onUpdateLayerById={updateLayerTransformById}
          value={
            activeLayer
              ? {
                  x: activeLayer.x,
                  y: activeLayer.y,
                  scale: activeLayer.scale,
                  rotation: activeLayer.rotation,
                }
              : { x: 50, y: 50, scale: 100, rotation: 0 }
          }
          defaultValue={{ x: 50, y: 50, scale: 100, rotation: 0 }}
          minScale={1}
          maxScale={400}
          scaleLabel={activeLayer?.type === 'text' ? 'Escala Texto' : 'Zoom'}
          onChange={updateActiveTransform}
        >
          {canvasPreviewNode}
        </MagneticCanvasEditor>
      ) : isDesktop ? (
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-[minmax(280px,340px)_1fr]">
          <div className="order-2 flex flex-col gap-2 rounded-md border border-subtle bg-input/40 p-2 md:order-1">
            {layersPanelContent}
          </div>

          <div className="order-1 md:order-2">
            {rightHeaderSlot && <div className="mb-2">{rightHeaderSlot}</div>}
            <MagneticCanvasEditor
              aspectClass={formatCfg.aspectClass}
              formatRatio={formatRatio}
              containerClassName={formatCfg.containerClass}
              grid={grid}
              onChangeGrid={onChangeGrid}
              selectedLayerId={selectedId}
              disabled={!activeLayer}
              expandToggleSlot={expandToggleSlot}
              historyActions={historyActions}
              controlsTopSlot={quickStaticTextSlot}
              tabs={desktopTabs}
              activeTabId={activeTab === 'layers' ? 'transform' : activeTab}
              onChangeTab={(id) => setActiveTab(id as StudioTabKey)}
              layers={editorLayerSummaries}
              onUpdateLayerById={updateLayerTransformById}
              value={
                activeLayer
                  ? {
                      x: activeLayer.x,
                      y: activeLayer.y,
                      scale: activeLayer.scale,
                      rotation: activeLayer.rotation,
                    }
                  : { x: 50, y: 50, scale: 100, rotation: 0 }
              }
              defaultValue={{ x: 50, y: 50, scale: 100, rotation: 0 }}
              minScale={1}
              maxScale={400}
              scaleLabel={activeLayer?.type === 'text' ? 'Escala Texto' : 'Zoom'}
              onChange={updateActiveTransform}
            >
              {canvasPreviewNode}
            </MagneticCanvasEditor>
          </div>
        </div>
      ) : (
        <div className={stackedFixedViewport ? 'flex min-h-0 flex-1 flex-col overflow-hidden' : ''}>
          {rightHeaderSlot && <div className="mb-2">{rightHeaderSlot}</div>}
          <MagneticCanvasEditor
            aspectClass={formatCfg.aspectClass}
            formatRatio={formatRatio}
            containerClassName={formatCfg.containerClass}
            grid={grid}
            onChangeGrid={onChangeGrid}
            selectedLayerId={selectedId}
            disabled={!activeLayer}
            stackedFixedViewport={stackedFixedViewport}
            expandToggleSlot={expandToggleSlot}
            historyActions={historyActions}
            controlsTopSlot={quickStaticTextSlot}
            tabs={resolvedTabs}
            activeTabId={activeTab}
            onChangeTab={(id) => setActiveTab(id as StudioTabKey)}
            layers={editorLayerSummaries}
            onUpdateLayerById={updateLayerTransformById}
            value={
              activeLayer
                ? {
                    x: activeLayer.x,
                    y: activeLayer.y,
                    scale: activeLayer.scale,
                    rotation: activeLayer.rotation,
                  }
                : { x: 50, y: 50, scale: 100, rotation: 0 }
            }
            defaultValue={{ x: 50, y: 50, scale: 100, rotation: 0 }}
            minScale={1}
            maxScale={400}
            scaleLabel={activeLayer?.type === 'text' ? 'Escala Texto' : 'Zoom'}
            onChange={updateActiveTransform}
          >
            {canvasPreviewNode}
          </MagneticCanvasEditor>
        </div>
      )}

      <AddLayerChoiceModal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        supportsDynamicTokens={Boolean(dynamicContext)}
        onPickImage={() => openFilePicker(null)}
        onPickText={() => setTextModalState({ open: true, editing: null })}
      />

      <TextLayerModal
        open={textModalState.open}
        initialLayer={textModalState.editing}
        canvasBgColor={bgColor}
        dynamicContext={dynamicContext}
        onClose={() => setTextModalState({ open: false, editing: null })}
        onSave={handleSaveTextLayer}
      />
    </>
  );
}
