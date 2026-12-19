import type { CreativeGrid } from '@wcambios/domain';
import { NumericInput } from '@wcambios/ui';
import { Crosshair, Grid3x3, Magnet, Plus, RotateCcw, RotateCw, ZoomIn } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { GridGuidesModal } from '../canvas-editor/GridGuidesModal.tsx';
import { SnapAnchorSelector, type SnapAnchor } from '../canvas-editor/SnapAnchorSelector.tsx';

export interface MagneticTransform {
  x: number;
  y: number;
  scale: number;
  rotation: number;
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
  /** Lista resumida de capas para clic directo y arrastre inmediato sin salto de coordenadas. */
  layers?: Array<MagneticTransform & { id: string }>;
  onSelectLayer?: (layerId: string) => void;
  onUpdateLayerById?: (layerId: string, next: MagneticTransform) => void;
  /** Id de capa HTML `[data-layer-id]` para medición real `DOMRect` de texto o imagen. */
  selectedLayerId?: string | null;
  elementWidthPct?: number;
  elementHeightPct?: number;
  invertDrag?: boolean;
  disabled?: boolean;
  /** En "three-column" renderiza controles en columna derecha y ajusta el lienzo central proporcionalmente a 10px arriba/abajo. */
  layoutMode?: 'stacked' | 'three-column';
  leftColumnSlot?: ReactNode;
  rightColumnHeaderSlot?: ReactNode;
  controlsTopSlot?: ReactNode;
  rightFooterSlot?: ReactNode;
  children: ReactNode;
}

function computeAxisLines(count: number): number[] {
  const safe = Math.max(0, Math.trunc(count));
  if (safe <= 0) return [];
  if (safe === 1) return [50];
  const lines: number[] = [];
  for (let i = 1; i < safe; i += 1) {
    lines.push(Number(((i * 100) / safe).toFixed(2)));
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
  const { rawPct, sizePct, guides, divisionsCount, canvasAxisPx, enabled, axisAnchor } = params;
  if (!enabled) return { value: Number(rawPct.toFixed(1)), matchedGuide: null };

  // Umbral en píxeles reales (~6px) limitado al 28% del paso entre celdas para evitar solapamientos en 20x20
  const pxPct = canvasAxisPx > 0 ? (6 / canvasAxisPx) * 100 : 1.5;
  const cellStepPct = divisionsCount >= 2 ? 100 / divisionsCount : 50;
  const threshold = Math.min(pxPct, cellStepPct * 0.28);

  const snapPoints = Array.from(new Set([...guides, 50]));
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
          bestVal = Number(cand.target.toFixed(1));
          bestGuide = g;
        }
      }
    }
  }

  return {
    value: Math.max(-150, Math.min(250, Number(bestVal.toFixed(1)))),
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
  onSelectLayer,
  onUpdateLayerById,
  selectedLayerId = null,
  elementWidthPct = 0,
  elementHeightPct = 0,
  invertDrag = false,
  disabled = false,
  layoutMode = 'stacked',
  leftColumnSlot,
  rightColumnHeaderSlot,
  controlsTopSlot,
  rightFooterSlot,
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
      const step = e.deltaY < 0 ? 2 : -2;
      const curr = latestValueRef.current;
      const nextScale = Math.max(minScale, Math.min(maxScale, Math.round(curr.scale + step)));
      if (nextScale !== curr.scale) {
        latestOnChangeRef.current({ ...curr, scale: nextScale });
      }
    };
    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [disabled, minScale, maxScale]);

  // Micro-desplazamiento preciso de la capa activa con teclas de flecha (Shift = 1%, normal = 0.2%)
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
      const step = e.shiftKey ? 1 : 0.2;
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
        x: Math.max(-150, Math.min(250, Number(nextX.toFixed(1)))),
        y: Math.max(-150, Math.min(250, Number(nextY.toFixed(1)))),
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
        const availW = Math.max(120, rect.width - 2);
        const unit = Math.max(1, Math.floor(availW / rw));
        setFittedSize({ w: unit * rw, h: unit * rh });
      }
    };

    recalc();
    const ro = new ResizeObserver(recalc);
    ro.observe(targetEl);
    return () => ro.disconnect();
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

    let hitLayerId: string | null = null;
    if (onSelectLayer && typeof document !== 'undefined' && typeof document.elementsFromPoint === 'function') {
      const stack = document.elementsFromPoint(e.clientX, e.clientY);
      for (const node of stack) {
        if (!(node instanceof HTMLElement)) continue;
        if (!canvasEl.contains(node)) continue;
        const holder = node.closest('[data-layer-id]') as HTMLElement | null;
        if (holder && canvasEl.contains(holder) && holder.dataset.layerId) {
          hitLayerId = holder.dataset.layerId;
          break;
        }
      }
    }

    const activeDragId = hitLayerId ?? selectedLayerId;
    if (hitLayerId && hitLayerId !== selectedLayerId) {
      onSelectLayer?.(hitLayerId);
    }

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
      nextObj = { ...curr, scale: Math.max(minScale, Math.min(maxScale, Math.round(parsed))) };
    } else if (field === 'rotation') {
      nextObj = { ...curr, rotation: Math.max(-360, Math.min(360, Math.round(parsed))) };
    } else {
      nextObj = { ...curr, [field]: Math.max(-150, Math.min(250, Number(parsed.toFixed(1)))) };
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

  const toolbarSection = (
    <div className="flex flex-wrap items-center justify-between gap-1">
      <div className="flex flex-wrap items-center gap-1">
        <button
          type="button"
          onClick={() => setGuidesModalOpen(true)}
          className="inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded border border-accent-subtle bg-accent-soft px-2 text-[11px] font-bold text-accent transition hover:opacity-85"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>
            Guías ({grid.vertical}×{grid.horizontal})
          </span>
        </button>
        <button
          type="button"
          onClick={() => setShowGuides((s) => !s)}
          title="Mostrar / ocultar líneas guía"
          className={`inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded border px-2 text-[11px] font-bold transition ${
            showGuides ? 'selected-subtle' : 'border-control bg-button-secondary text-muted'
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
            snapEnabled ? 'selected-subtle' : 'border-control bg-button-secondary text-muted'
          }`}
        >
          <Magnet className="h-3.5 w-3.5" />
          <span>Imán</span>
        </button>
      </div>

      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={disabled}
          onClick={() => onChange({ ...value, x: 50, y: 50 })}
          className="inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded border border-control bg-button-secondary px-2 text-[11px] font-bold text-primary transition hover:bg-accent-soft hover:text-accent disabled:opacity-40"
        >
          <Crosshair className="h-3.5 w-3.5" />
          <span>Centrar</span>
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => onChange(defaultValue)}
          title="Restablecer posición, tamaño y giro"
          className="inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded border border-control bg-button-secondary px-2 text-[11px] font-bold text-muted transition hover:text-primary disabled:opacity-40"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );

  const canvasViewport = (
    <div
      ref={stackedProbeRef}
      className={`mx-auto flex w-full items-center justify-center ${
        layoutMode === 'three-column' ? 'h-full' : containerClassName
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

          {showGuides && (
            <div className="pointer-events-none absolute inset-0 z-30">
              {vLines.map((g, idx) => {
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
              {hLines.map((g, idx) => {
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
          value={Math.max(minScale, Math.min(maxScale, Math.round(value.scale)))}
          onChange={(e) => onChange({ ...value, scale: Number(e.target.value) })}
          className="min-w-0 flex-1 accent-[#2548E8]"
        />
        <div className="w-[106px] shrink-0">
          <NumericInput
            compact
            disabled={disabled}
            min={minScale}
            max={maxScale}
            step={1}
            decimals={0}
            suffix="%"
            ariaLabel={scaleLabel}
            value={Math.round(value.scale)}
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
            step={0.5}
            decimals={1}
            allowNegative
            ariaLabel="Posición X"
            value={Number(value.x.toFixed(1))}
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
            step={0.5}
            decimals={1}
            allowNegative
            ariaLabel="Posición Y"
            value={Number(value.y.toFixed(1))}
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

          <div className="order-3 flex min-h-0 flex-col gap-2 overflow-y-auto overscroll-contain rounded-md border border-subtle bg-input/30 p-2">
            {rightColumnHeaderSlot}
            {toolbarSection}
            <SnapAnchorSelector value={anchor} onChange={setAnchor} />
            {controlsTopSlot}
            {numericControls}
            {rightFooterSlot}
          </div>
        </div>
      ) : (
        <div className="space-y-1.5">
          {toolbarSection}
          {canvasViewport}
          <SnapAnchorSelector value={anchor} onChange={setAnchor} />
          {controlsTopSlot}
          {numericControls}
          {rightFooterSlot}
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
