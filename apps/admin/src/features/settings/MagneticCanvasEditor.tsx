import type { CreativeGrid } from '@wcambios/domain';
import { NumericInput } from '@wcambios/ui';
import { Crosshair, Grid3x3, Magnet, Plus, Redo2, RotateCcw, RotateCw, Undo2, ZoomIn } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { GridGuidesModal } from '../canvas-editor/GridGuidesModal.tsx';
import { SnapAnchorSelector, type SnapAnchor } from '../canvas-editor/SnapAnchorSelector.tsx';

export interface MagneticTransform {
  x: number;
  y: number;
  scale: number;
  rotation: number;
}

export interface StudioTabItem {
  id: string;
  label: string;
  icon: ReactNode;
  content?: ReactNode;
}

export interface StudioHistoryActions {
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
}

interface MagneticCanvasEditorProps {
  aspectClass: string;
  formatRatio?: number;
  containerClassName?: string;
  grid: CreativeGrid;
  onChangeGrid: (grid: CreativeGrid) => void;
  value: MagneticTransform;
  minScale: number;
  maxScale: number;
  scaleLabel?: string;
  defaultValue: MagneticTransform;
  onChange: (next: MagneticTransform) => void;
  /** Lista resumida de capas para arrastre directo de la capa seleccionada en el panel de capas. */
  layers?: Array<MagneticTransform & { id: string }>;
  onUpdateLayerById?: (layerId: string, next: MagneticTransform) => void;
  /** Id de capa HTML `[data-layer-id]` para medición real `DOMRect` de texto o imagen. */
  selectedLayerId?: string | null;
  elementWidthPct?: number;
  elementHeightPct?: number;
  invertDrag?: boolean;
  disabled?: boolean;
  /** En "three-column" renderiza controles en columna derecha y ajusta el lienzo central proporcionalmente a 10px arriba/abajo. */
  layoutMode?: 'stacked' | 'three-column';
  stackedFixedViewport?: boolean;
  leftColumnSlot?: ReactNode;
  rightColumnHeaderSlot?: ReactNode;
  expandToggleSlot?: ReactNode;
  historyActions?: StudioHistoryActions;
  controlsTopSlot?: ReactNode;
  rightFooterSlot?: ReactNode;
  tabs?: StudioTabItem[];
  activeTabId?: string;
  onChangeTab?: (tabId: string) => void;
  children: ReactNode;
}

function computeAxisLines(count: number): number[] {
  const safe = Math.max(0, Math.trunc(count));
  if (safe <= 0) return [];
  // Dibuja exactamente `count` líneas guía equidistantes interiores (ej. 4 -> 20, 40, 60, 80)
  const lines: number[] = [];
  for (let i = 1; i <= safe; i += 1) {
    lines.push(Number(((i * 100) / (safe + 1)).toFixed(2)));
  }
  return lines;
}

type AxisAnchor = 'auto' | 'start' | 'center' | 'end';

function extractAxisAnchor(anchor: SnapAnchor, axis: 'x' | 'y'): AxisAnchor {
  if (anchor === 'auto') return 'auto';
  if (axis === 'x') {
    if (anchor.endsWith('l')) return 'start';
    if (anchor.endsWith('r')) return 'end';
    return 'center';
  }
  if (anchor.startsWith('t')) return 'start';
  if (anchor.startsWith('b')) return 'end';
  return 'center';
}

function snapAxisHybrid(params: {
  rawPct: number;
  sizePct: number;
  guides: number[];
  divisionsCount: number;
  canvasAxisPx: number;
  enabled: boolean;
  axisAnchor: AxisAnchor;
}): { value: number; matchedGuide: number | null } {
  const { rawPct, sizePct, guides, canvasAxisPx, enabled, axisAnchor } = params;
  // Si Imán está desactivado se desactiva por completo (sin guías ni centro)
  if (!enabled) return { value: Number(rawPct.toFixed(2)), matchedGuide: null };

  // Con guías 0×0 y el Imán activo, habilita el imán central 1×1 (50%); si hay guías, usa exactamente esas guías
  const effectiveGuides = guides.length === 0 ? [50] : Array.from(new Set(guides));

  // Umbral en píxeles reales (~6px) limitado al 28% del espacio entre guías para evitar solapamientos densos
  const pxPct = canvasAxisPx > 0 ? (6 / canvasAxisPx) * 100 : 1.5;
  const cellStepPct = 100 / (effectiveGuides.length + 1);
  const threshold = Math.min(pxPct, cellStepPct * 0.28);

  const snapPoints = effectiveGuides;
  const half = Math.max(0, sizePct) / 2;

  let bestVal = rawPct;
  let bestScore = Number.POSITIVE_INFINITY;
  let bestGuide: number | null = null;

  for (const g of snapPoints) {
    const offsets: Array<{ target: number; penalty: number }> =
      axisAnchor === 'center'
        ? [{ target: g, penalty: 0 }]
        : axisAnchor === 'start'
          ? [{ target: g + half, penalty: 0 }]
          : axisAnchor === 'end'
            ? [{ target: g - half, penalty: 0 }]
            : sizePct > 0.5
              ? [
                  { target: g, penalty: 0 },
                  { target: g + half, penalty: 0.12 },
                  { target: g - half, penalty: 0.12 },
                ]
              : [{ target: g, penalty: 0 }];

    for (const cand of offsets) {
      const dist = Math.abs(rawPct - cand.target);
      if (dist <= threshold) {
        // Desempate ligeramente favorable al centro real (50%) y al centro del elemento
        const centerBonus = Math.abs(g - 50) < 0.05 ? -0.05 : 0;
        const score = dist + cand.penalty + centerBonus;
        if (score < bestScore) {
          bestScore = score;
          bestVal = Number(cand.target.toFixed(2));
          bestGuide = g;
        }
      }
    }
  }

  return {
    value: Math.max(-150, Math.min(250, Number(bestVal.toFixed(2)))),
    matchedGuide: bestGuide,
  };
}

/**
 * Lienzo táctil/ratón con:
 * - Imán híbrido Canva/Figma (`Auto` + selector 9 puntos) y medición real `DOMRect`
 * - Sensibilidad adaptativa en ~6px (máx 28% de celda en 20×20) y guías/selección finas de `1px`
 * - Modal `+ Guías` V×H sin límite y controles sincronizados `Zoom %`, `X %`, `Y %`, `Giro °`
 */
export function MagneticCanvasEditor({
  aspectClass,
  formatRatio = 1,
  containerClassName = '',
  grid,
  onChangeGrid,
  value,
  minScale,
  maxScale,
  scaleLabel = 'Zoom',
  defaultValue,
  onChange,
  layers,
  onUpdateLayerById,
  selectedLayerId = null,
  elementWidthPct = 0,
  elementHeightPct = 0,
  invertDrag = false,
  disabled = false,
  layoutMode = 'stacked',
  stackedFixedViewport = false,
  leftColumnSlot,
  rightColumnHeaderSlot,
  expandToggleSlot,
  historyActions,
  controlsTopSlot,
  rightFooterSlot,
  tabs,
  activeTabId,
  onChangeTab,
  children,
}: MagneticCanvasEditorProps) {
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const centerSlotRef = useRef<HTMLDivElement | null>(null);
  const stackedProbeRef = useRef<HTMLDivElement | null>(null);
  const [fittedSize, setFittedSize] = useState<{ w: number; h: number } | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    layerId: string | null;
    startClientX: number;
    startClientY: number;
    startTransform: MagneticTransform;
    measuredWPct: number;
    measuredHPct: number;
  } | null>(null);

  const [guidesModalOpen, setGuidesModalOpen] = useState(false);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [showGuides, setShowGuides] = useState(true);
  const [anchor, setAnchor] = useState<SnapAnchor>('auto');
  const [activeGuideX, setActiveGuideX] = useState<number | null>(null);
  const [activeGuideY, setActiveGuideY] = useState<number | null>(null);

  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{ startDist: number; startScale: number } | null>(null);
  const latestValueRef = useRef(value);
  const latestOnChangeRef = useRef(onChange);
  latestValueRef.current = value;
  latestOnChangeRef.current = onChange;

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const handleWheel = (e: WheelEvent) => {
      if (disabled) return;
      e.preventDefault();
      // En Windows/Chrome Shift+rueda suele llegar en deltaX en lugar de deltaY
      const delta = e.deltaY !== 0 ? e.deltaY : e.deltaX;
      if (delta === 0) return;
      const stepSize = e.shiftKey ? 2 : 0.5;
      const step = delta < 0 ? stepSize : -stepSize;
      const curr = latestValueRef.current;
      const nextScale = Math.max(
        minScale,
        Math.min(maxScale, Number((curr.scale + step).toFixed(1))),
      );
      if (nextScale !== curr.scale) {
        const nextObj = { ...curr, scale: nextScale };
        latestValueRef.current = nextObj;
        latestOnChangeRef.current(nextObj);
      }
    };
    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [disabled, minScale, maxScale]);

  // Micro-desplazamiento preciso de la capa activa con teclas de flecha (Shift = 0.5%, normal = 0.05%)
  useEffect(() => {
    if (disabled) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.key !== 'ArrowLeft' &&
        e.key !== 'ArrowRight' &&
        e.key !== 'ArrowUp' &&
        e.key !== 'ArrowDown'
      ) {
        return;
      }
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (typeof document !== 'undefined' && document.querySelector('[aria-modal="true"]')) {
        return;
      }
      e.preventDefault();
      const step = e.shiftKey ? 0.5 : 0.05;
      const sign = invertDrag ? -1 : 1;
      const curr = latestValueRef.current;
      let nextX = curr.x;
      let nextY = curr.y;
      if (e.key === 'ArrowLeft') nextX -= step * sign;
      if (e.key === 'ArrowRight') nextX += step * sign;
      if (e.key === 'ArrowUp') nextY -= step * sign;
      if (e.key === 'ArrowDown') nextY += step * sign;
      const nextObj: MagneticTransform = {
        ...curr,
        x: Math.max(-150, Math.min(250, Number(nextX.toFixed(2)))),
        y: Math.max(-150, Math.min(250, Number(nextY.toFixed(2)))),
      };
      latestValueRef.current = nextObj;
      latestOnChangeRef.current(nextObj);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [disabled, invertDrag]);

  // Dimensiona el lienzo a múltiplos enteros exactos de 1:1 (2:2), 9:16 o 16:9 sin bordes internos que alteren la proporción
  useEffect(() => {
    const targetEl = layoutMode === 'three-column' ? centerSlotRef.current : stackedProbeRef.current;
    if (!targetEl || typeof ResizeObserver === 'undefined') return;

    const getRatioParts = (r: number): { rw: number; rh: number } => {
      if (Math.abs(r - 16 / 9) < 0.05) return { rw: 16, rh: 9 };
      if (Math.abs(r - 9 / 16) < 0.05) return { rw: 9, rh: 16 };
      return { rw: 2, rh: 2 };
    };

    const recalc = () => {
      const rect = targetEl.getBoundingClientRect();
      const { rw, rh } = getRatioParts(formatRatio);
      if (layoutMode === 'three-column') {
        const availW = Math.max(120, rect.width - 18);
        const availH = Math.max(120, rect.height - 22);
        const unit = Math.max(1, Math.floor(Math.min(availW / rw, availH / rh)));
        setFittedSize({ w: unit * rw, h: unit * rh });
      } else {
        const isMobileViewport = typeof window !== 'undefined' && window.innerWidth < 768;
        // Margen lateral uniforme de 20px por lado en móvil (40px + 2px borde) para scroll vertical táctil
        const availW = Math.max(120, rect.width - (isMobileViewport ? 42 : 2));
        if (isMobileViewport && typeof window !== 'undefined') {
          // Misma cota expandido o contraído para conservar exactamente el mismo tamaño del lienzo
          const availH = Math.max(150, Math.floor(window.innerHeight * 0.56));
          const unit = Math.max(1, Math.floor(Math.min(availW / rw, availH / rh)));
          setFittedSize({ w: unit * rw, h: unit * rh });
        } else {
          const unit = Math.max(1, Math.floor(availW / rw));
          setFittedSize({ w: unit * rw, h: unit * rh });
        }
      }
    };

    recalc();
    const ro = new ResizeObserver(recalc);
    ro.observe(targetEl);
    if (layoutMode !== 'three-column' && typeof window !== 'undefined') {
      window.addEventListener('resize', recalc);
    }
    return () => {
      ro.disconnect();
      if (layoutMode !== 'three-column' && typeof window !== 'undefined') {
        window.removeEventListener('resize', recalc);
      }
    };
  }, [layoutMode, formatRatio, containerClassName]);

  const vLines = useMemo(() => computeAxisLines(grid.vertical), [grid.vertical]);
  const hLines = useMemo(() => computeAxisLines(grid.horizontal), [grid.horizontal]);

  const measureSelectedSizePct = (rect: DOMRect, targetLayerId: string | null = selectedLayerId) => {
    if (targetLayerId) {
      const layerEl = canvasRef.current?.querySelector(`[data-layer-id="${targetLayerId}"]`);
      if (layerEl) {
        const lr = layerEl.getBoundingClientRect();
        if (lr.width > 0 && lr.height > 0 && rect.width > 0 && rect.height > 0) {
          return {
            wPct: (lr.width / rect.width) * 100,
            hPct: (lr.height / rect.height) * 100,
          };
        }
      }
    }
    return { wPct: elementWidthPct, hPct: elementHeightPct };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    const canvasEl = canvasRef.current;
    const rect = canvasEl?.getBoundingClientRect();
    if (!canvasEl || !rect) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);

    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (activePointersRef.current.size === 2) {
      dragRef.current = null;
      setActiveGuideX(null);
      setActiveGuideY(null);
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      pinchRef.current = { startDist: Math.max(10, dist), startScale: value.scale };
      return;
    }

    // Selección exclusiva desde las tarjetas de Capas: mover o tocar el lienzo siempre opera la capa activa
    const activeDragId = selectedLayerId;

    const matchedLayer = activeDragId ? layers?.find((l) => l.id === activeDragId) : undefined;
    const startTransform: MagneticTransform = matchedLayer
      ? {
          x: matchedLayer.x,
          y: matchedLayer.y,
          scale: matchedLayer.scale,
          rotation: matchedLayer.rotation,
        }
      : { ...value };

    const measured = measureSelectedSizePct(rect, activeDragId);
    dragRef.current = {
      pointerId: e.pointerId,
      layerId: activeDragId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startTransform,
      measuredWPct: measured.wPct,
      measuredHPct: measured.hPct,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    if (activePointersRef.current.size >= 2 && pinchRef.current) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const nextScale = Math.max(
        minScale,
        Math.min(maxScale, Math.round(pinchRef.current.startScale * (dist / pinchRef.current.startDist))),
      );
      if (nextScale !== latestValueRef.current.scale) {
        onChange({ ...latestValueRef.current, scale: nextScale });
      }
      return;
    }

    const drag = dragRef.current;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!drag || drag.pointerId !== e.pointerId || !rect || rect.width <= 0 || rect.height <= 0) return;

    const sign = invertDrag ? -1 : 1;
    const dxPct = ((e.clientX - drag.startClientX) / rect.width) * 100 * sign;
    const dyPct = ((e.clientY - drag.startClientY) / rect.height) * 100 * sign;

    const sx = snapAxisHybrid({
      rawPct: drag.startTransform.x + dxPct,
      sizePct: drag.measuredWPct,
      guides: vLines,
      divisionsCount: grid.vertical,
      canvasAxisPx: rect.width,
      enabled: snapEnabled,
      axisAnchor: extractAxisAnchor(anchor, 'x'),
    });
    const sy = snapAxisHybrid({
      rawPct: drag.startTransform.y + dyPct,
      sizePct: drag.measuredHPct,
      guides: hLines,
      divisionsCount: grid.horizontal,
      canvasAxisPx: rect.height,
      enabled: snapEnabled,
      axisAnchor: extractAxisAnchor(anchor, 'y'),
    });
    setActiveGuideX(sx.matchedGuide);
    setActiveGuideY(sy.matchedGuide);
    const nextTransform = { ...drag.startTransform, x: sx.value, y: sy.value };
    if (drag.layerId && onUpdateLayerById) {
      onUpdateLayerById(drag.layerId, nextTransform);
    } else {
      onChange(nextTransform);
    }
  };

  const clearDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) {
      pinchRef.current = null;
    }
    if (dragRef.current?.pointerId === e.pointerId) {
      dragRef.current = null;
      setActiveGuideX(null);
      setActiveGuideY(null);
    }
  };

  const commitNumericField = (field: keyof MagneticTransform, parsed: number) => {
    if (!Number.isFinite(parsed)) return;
    const curr = latestValueRef.current;
    let nextObj: MagneticTransform;
    if (field === 'scale') {
      nextObj = { ...curr, scale: Math.max(minScale, Math.min(maxScale, Number(parsed.toFixed(1)))) };
    } else if (field === 'rotation') {
      nextObj = { ...curr, rotation: Math.max(-360, Math.min(360, Math.round(parsed))) };
    } else {
      nextObj = { ...curr, [field]: Math.max(-150, Math.min(250, Number(parsed.toFixed(2)))) };
    }
    latestValueRef.current = nextObj;
    onChange(nextObj);
  };

  const rotateStep = (delta: number) => {
    const curr = latestValueRef.current;
    const next = curr.rotation + delta;
    const wrapped = ((next % 360) + 360) % 360;
    const nextObj = { ...curr, rotation: wrapped > 180 ? wrapped - 360 : wrapped };
    latestValueRef.current = nextObj;
    onChange(nextObj);
  };

  const hasGuides = grid.vertical > 0 || grid.horizontal > 0;
  const squareToolBtnClass =
    'inline-flex h-[30px] w-[30px] shrink-0 cursor-pointer items-center justify-center rounded border border-control bg-button-secondary text-muted transition hover:bg-accent-soft hover:text-accent disabled:opacity-40';

  const toolbarSection = (
    <div className="flex flex-wrap items-center justify-between gap-1">
      <div className="flex flex-wrap items-center gap-1">
        <button
          type="button"
          onClick={() => setGuidesModalOpen(true)}
          className={`inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded border px-2 text-[11px] font-bold transition ${
            hasGuides
              ? 'border-accent-subtle bg-accent-soft text-accent hover:opacity-85'
              : 'border-control bg-button-secondary text-muted hover:bg-accent-soft hover:text-accent'
          }`}
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{hasGuides ? `Guías (${grid.vertical}×${grid.horizontal})` : 'Guías (0)'}</span>
        </button>
        <button
          type="button"
          onClick={() => setShowGuides((s) => !s)}
          title="Mostrar / ocultar líneas guía"
          className={`inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded border px-2 text-[11px] font-bold transition ${
            showGuides
              ? 'selected-subtle hover:opacity-85'
              : 'border-control bg-button-secondary text-muted hover:bg-accent-soft hover:text-accent'
          }`}
        >
          <Grid3x3 className="h-3.5 w-3.5" />
          <span>Ver</span>
        </button>
        <button
          type="button"
          onClick={() => setSnapEnabled((s) => !s)}
          title="Activar / desactivar imán magnético"
          className={`inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded border px-2 text-[11px] font-bold transition ${
            snapEnabled
              ? 'selected-subtle hover:opacity-85'
              : 'border-control bg-button-secondary text-muted hover:bg-accent-soft hover:text-accent'
          }`}
        >
          <Magnet className="h-3.5 w-3.5" />
          <span>Imán</span>
        </button>
      </div>

      <div className="flex items-center gap-1">
        {historyActions && (
          <>
            <button
              type="button"
              disabled={!historyActions.canUndo}
              onClick={historyActions.onUndo}
              title="Deshacer (Ctrl+Z)"
              aria-label="Deshacer"
              className={squareToolBtnClass}
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={!historyActions.canRedo}
              onClick={historyActions.onRedo}
              title="Rehacer (Ctrl+Y)"
              aria-label="Rehacer"
              className={squareToolBtnClass}
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
          </>
        )}
        <button
          type="button"
          disabled={disabled}
          onClick={() => onChange({ ...value, x: 50, y: 50 })}
          title="Centrar elemento"
          aria-label="Centrar elemento"
          className="inline-flex h-[30px] w-[30px] shrink-0 cursor-pointer items-center justify-center rounded border border-control bg-button-secondary text-primary transition hover:bg-accent-soft hover:text-accent disabled:opacity-40"
        >
          <Crosshair className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => onChange(defaultValue)}
          title="Restablecer posición, tamaño y giro"
          aria-label="Restablecer posición, tamaño y giro"
          className="inline-flex h-[30px] w-[30px] shrink-0 cursor-pointer items-center justify-center rounded border border-control bg-button-secondary text-primary transition hover:bg-accent-soft hover:text-accent disabled:opacity-40"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
        {expandToggleSlot}
      </div>
    </div>
  );

  const canvasViewport = (
    <div
      ref={stackedProbeRef}
      className={`mx-auto flex w-full items-center justify-center ${
        layoutMode === 'three-column' ? 'h-full' : `touch-pan-y px-5 md:px-0 ${containerClassName}`
      }`}
    >
      <div className="shrink-0 overflow-hidden rounded-none border border-subtle">
        <div
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={clearDrag}
          onPointerCancel={clearDrag}
          style={{
            touchAction: 'none',
            ...(fittedSize
              ? { width: `${fittedSize.w}px`, height: `${fittedSize.h}px` }
              : undefined),
          }}
          className={`relative overflow-hidden bg-[#040d3a] select-none ${
            disabled ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'
          } ${fittedSize ? '' : `w-full ${aspectClass}`}`}
        >
          {children}

          {(showGuides || (snapEnabled && (activeGuideX !== null || activeGuideY !== null))) && (
            <div className="pointer-events-none absolute inset-0 z-30">
              {showGuides &&
                vLines.map((g, idx) => {
                  const isActive = activeGuideX !== null && Math.abs(activeGuideX - g) < 0.2;
                  return (
                    <div
                      key={`v-${idx}-${g}`}
                      style={{
                        left: `${g}%`,
                        borderColor: !isActive && grid.color ? grid.color : undefined,
                      }}
                      className={`absolute top-0 bottom-0 transition-colors ${
                        isActive
                          ? 'w-px bg-cyan-400'
                          : `w-px border-l border-dashed ${grid.color ? '' : 'border-white/30'}`
                      }`}
                    />
                  );
                })}
              {snapEnabled && vLines.length === 0 && activeGuideX !== null && (
                <div
                  style={{ left: `${activeGuideX}%` }}
                  className="absolute top-0 bottom-0 w-px bg-cyan-400"
                />
              )}
              {showGuides &&
                hLines.map((g, idx) => {
                  const isActive = activeGuideY !== null && Math.abs(activeGuideY - g) < 0.2;
                  return (
                    <div
                      key={`h-${idx}-${g}`}
                      style={{
                        top: `${g}%`,
                        borderColor: !isActive && grid.color ? grid.color : undefined,
                      }}
                      className={`absolute right-0 left-0 transition-colors ${
                        isActive
                          ? 'h-px bg-cyan-400'
                          : `h-px border-t border-dashed ${grid.color ? '' : 'border-white/30'}`
                      }`}
                    />
                  );
                })}
              {snapEnabled && hLines.length === 0 && activeGuideY !== null && (
                <div
                  style={{ top: `${activeGuideY}%` }}
                  className="absolute right-0 left-0 h-px bg-cyan-400"
                />
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  const numericControls = (
    <div className="space-y-1.5 rounded border border-subtle bg-input p-2 text-[11px] tabular-nums">
      <div className="flex items-center gap-2">
        <ZoomIn className="h-3.5 w-3.5 shrink-0 text-accent" />
        <span className="shrink-0 font-semibold text-muted">{scaleLabel}:</span>
        <input
          type="range"
          disabled={disabled}
          min={minScale}
          max={maxScale}
          step={0.5}
          value={Math.max(minScale, Math.min(maxScale, Number(value.scale.toFixed(1))))}
          onChange={(e) => onChange({ ...value, scale: Number(e.target.value) })}
          className="min-w-0 flex-1 accent-[#2548E8]"
        />
        <div className="w-[106px] shrink-0">
          <NumericInput
            compact
            disabled={disabled}
            min={minScale}
            max={maxScale}
            step={0.5}
            decimals={1}
            suffix="%"
            ariaLabel={scaleLabel}
            value={Number(value.scale.toFixed(1))}
            onChange={(next) => commitNumericField('scale', next)}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 items-center gap-1.5">
        <div className="flex items-center gap-1">
          <span className="shrink-0 text-[10px] font-bold text-muted">X</span>
          <NumericInput
            compact
            disabled={disabled}
            min={-150}
            max={250}
            step={0.01}
            decimals={2}
            minDecimals={2}
            allowNegative
            ariaLabel="Posición X"
            value={Number(value.x.toFixed(2))}
            onChange={(next) => commitNumericField('x', next)}
          />
        </div>
        <div className="flex items-center gap-1">
          <span className="shrink-0 text-[10px] font-bold text-muted">Y</span>
          <NumericInput
            compact
            disabled={disabled}
            min={-150}
            max={250}
            step={0.01}
            decimals={2}
            minDecimals={2}
            allowNegative
            ariaLabel="Posición Y"
            value={Number(value.y.toFixed(2))}
            onChange={(next) => commitNumericField('y', next)}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 items-center gap-1.5">
        <div className="flex items-center gap-1">
          <span className="shrink-0 text-[10px] font-bold text-muted">Giro</span>
          <NumericInput
            compact
            disabled={disabled}
            min={-360}
            max={360}
            step={1}
            decimals={0}
            allowNegative
            suffix="°"
            ariaLabel="Giro en grados"
            value={Math.round(value.rotation)}
            onChange={(next) => commitNumericField('rotation', next)}
          />
        </div>
        <button
          type="button"
          disabled={disabled}
          onClick={() => rotateStep(15)}
          title="Girar +15°"
          className="inline-flex min-h-[30px] w-full cursor-pointer items-center justify-center gap-1 rounded border border-control bg-button-secondary px-2 text-[11px] font-bold text-primary transition hover:bg-accent-soft hover:text-accent disabled:opacity-40"
        >
          <RotateCw className="h-3 w-3 text-accent" />
          <span>+15°</span>
        </button>
      </div>
    </div>
  );

  const transformTabBody = (
    <div className="space-y-2">
      <SnapAnchorSelector value={anchor} onChange={setAnchor} />
      {controlsTopSlot}
      {numericControls}
    </div>
  );

  const hasTabs = Array.isArray(tabs) && tabs.length > 0;
  const currentTab = hasTabs
    ? tabs.find((t) => t.id === activeTabId) || tabs[0]
    : null;
  const activeTabBody = currentTab
    ? currentTab.content !== undefined
      ? currentTab.content
      : transformTabBody
    : null;

  const tabsBarNode = hasTabs ? (
    <div
      className="grid gap-1 rounded-md border border-subtle bg-card p-1"
      style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}
    >
      {tabs.map((tab) => {
        const isActive = currentTab?.id === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChangeTab?.(tab.id)}
            className={`inline-flex min-h-[34px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded px-1 py-1 text-[10px] leading-none font-bold transition sm:flex-row sm:gap-1.5 sm:px-2 sm:text-[11px] ${
              isActive ? 'selected-subtle shadow-btn hover:opacity-85' : 'text-muted hover:text-primary'
            }`}
          >
            {tab.icon}
            <span className="max-w-full truncate">{tab.label}</span>
          </button>
        );
      })}
    </div>
  ) : null;

  return (
    <>
      {layoutMode === 'three-column' ? (
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 md:grid-cols-[320px_minmax(0,1fr)_340px] lg:grid-cols-[350px_minmax(0,1fr)_380px] xl:grid-cols-[380px_minmax(0,1fr)_410px]">
          <div className="order-2 flex min-h-0 flex-col gap-2 overflow-hidden rounded-md border border-subtle bg-input/30 p-2 md:order-1">
            {leftColumnSlot}
          </div>

          <div
            ref={centerSlotRef}
            className="order-1 flex min-h-0 items-center justify-center rounded-md border border-subtle bg-input/20 px-2 py-[10px] md:order-2"
          >
            {canvasViewport}
          </div>

          <div className="order-3 flex min-h-0 flex-col overflow-hidden rounded-md border border-subtle bg-input/30 p-2">
            <div className="shrink-0 space-y-2 border-b border-subtle/60 pb-2">
              {rightColumnHeaderSlot}
              {toolbarSection}
              {tabsBarNode}
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pt-2 pr-0.5">
              {hasTabs ? (
                activeTabBody
              ) : (
                <div className="space-y-2">
                  {transformTabBody}
                  {rightFooterSlot}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : stackedFixedViewport ? (
        <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-hidden">
          <div className="shrink-0 space-y-1.5">
            {toolbarSection}
            {canvasViewport}
            {tabsBarNode}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pr-0.5">
            {hasTabs ? (
              activeTabBody
            ) : (
              <div className="space-y-2">
                {transformTabBody}
                {rightFooterSlot}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          {toolbarSection}
          {canvasViewport}
          {tabsBarNode}
          {hasTabs ? (
            <div>{activeTabBody}</div>
          ) : (
            <div className="space-y-1.5">
              {transformTabBody}
              {rightFooterSlot}
            </div>
          )}
        </div>
      )}

      <GridGuidesModal
        open={guidesModalOpen}
        value={grid}
        onClose={() => setGuidesModalOpen(false)}
        onApply={onChangeGrid}
      />
    </>
  );
}
