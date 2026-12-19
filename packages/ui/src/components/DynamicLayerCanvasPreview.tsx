import {
  resolveDynamicTemplate,
  resolveEffectiveOutlineMode,
  type AdCampaignFormat,
  type CreativeLayer,
  type DynamicAdsContext,
} from '@wcambios/domain';
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { loadAdvertisingFontsOnDemand } from '../utils/fontsLoader.ts';
import { OutlinedTextBlock } from './OutlinedTextBlock.tsx';

export type ResizeHandleId = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

const RESIZE_HANDLES: ReadonlyArray<{
  id: ResizeHandleId;
  posClass: string;
  insetPosClass: string;
  cursor: string;
}> = [
  { id: 'nw', posClass: 'left-0 top-0 -translate-x-1/2 -translate-y-1/2', insetPosClass: 'left-0 top-0', cursor: 'nwse-resize' },
  { id: 'n', posClass: 'left-1/2 top-0 -translate-x-1/2 -translate-y-1/2', insetPosClass: 'left-1/2 top-0 -translate-x-1/2', cursor: 'ns-resize' },
  { id: 'ne', posClass: 'right-0 top-0 translate-x-1/2 -translate-y-1/2', insetPosClass: 'right-0 top-0', cursor: 'nesw-resize' },
  { id: 'e', posClass: 'right-0 top-1/2 translate-x-1/2 -translate-y-1/2', insetPosClass: 'right-0 top-1/2 -translate-y-1/2', cursor: 'ew-resize' },
  { id: 'se', posClass: 'right-0 bottom-0 translate-x-1/2 translate-y-1/2', insetPosClass: 'right-0 bottom-0', cursor: 'nwse-resize' },
  { id: 's', posClass: 'left-1/2 bottom-0 -translate-x-1/2 translate-y-1/2', insetPosClass: 'left-1/2 bottom-0 -translate-x-1/2', cursor: 'ns-resize' },
  { id: 'sw', posClass: 'left-0 bottom-0 -translate-x-1/2 translate-y-1/2', insetPosClass: 'left-0 bottom-0', cursor: 'nesw-resize' },
  { id: 'w', posClass: 'left-0 top-1/2 -translate-x-1/2 -translate-y-1/2', insetPosClass: 'left-0 top-1/2 -translate-y-1/2', cursor: 'ew-resize' },
];

interface DynamicLayerCanvasPreviewProps {
  format?: AdCampaignFormat;
  bgColor: string;
  layers: CreativeLayer[];
  resolveImageUrl: (assetKey: string, updatedAt: number, layerId?: string) => string;
  dynamicContext?: DynamicAdsContext;
  selectedLayerId?: string | null;
  interactive?: boolean;
  onResizeHandlePointerDown?: (
    e: ReactPointerEvent<HTMLButtonElement>,
    layerId: string,
    handle: ResizeHandleId,
  ) => void;
  fillContainer?: boolean;
  className?: string;
}

const FORMAT_ASPECT_CLASS: Record<AdCampaignFormat, string> = {
  '1:1': 'aspect-square',
  '16:9': 'aspect-video',
  '9:16': 'aspect-[9/16]',
};

/**
 * Renderizador vivo de composiciones multicapa (imágenes + texto + tokens dinámicos).
 * Usa unidades `cqw` y medición real de ancho para escalar contornos SVG con paridad 1:1.
 */
export function DynamicLayerCanvasPreview({
  format = '1:1',
  bgColor,
  layers,
  resolveImageUrl,
  dynamicContext,
  selectedLayerId = null,
  interactive = false,
  onResizeHandlePointerDown,
  fillContainer = false,
  className = '',
}: DynamicLayerCanvasPreviewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [containerWidth, setContainerWidth] = useState(320);

  const renderSelectionBox = (layerId: string, insetHandles: boolean, visualInvScale = 1) => {
    const borderPx = Math.max(0.5, visualInvScale);
    const boxSize = Math.max(6, 16 * visualInvScale);
    const dotSize = Math.max(3, 8 * visualInvScale);
    return (
      <>
        <div
          style={{ borderWidth: `${borderPx}px` }}
          className="pointer-events-none absolute inset-0 rounded-none border-cyan-400"
        />
        {onResizeHandlePointerDown &&
          RESIZE_HANDLES.map((h) => (
            <button
              key={h.id}
              type="button"
              data-resize-handle={h.id}
              data-resize-layer-id={layerId}
              aria-label={`Redimensionar ${h.id}`}
              onPointerDown={(e) => {
                e.stopPropagation();
                onResizeHandlePointerDown(e, layerId, h.id);
              }}
              style={{ width: `${boxSize}px`, height: `${boxSize}px`, cursor: h.cursor }}
              className={`pointer-events-auto absolute z-20 flex items-center justify-center rounded-none bg-transparent ${
                insetHandles ? h.insetPosClass : h.posClass
              }`}
            >
              <span
                style={{
                  width: `${dotSize}px`,
                  height: `${dotSize}px`,
                  borderWidth: `${Math.max(0.75, visualInvScale)}px`,
                }}
                className="block rounded-none border-cyan-500 bg-white shadow-sm"
              />
            </button>
          ))}
      </>
    );
  };

  useEffect(() => {
    const families = layers
      .filter((l) => l.type === 'text' && l.visible)
      .map((l) => (l.type === 'text' ? l.fontFamily : ''));
    loadAdvertisingFontsOnDemand(families);
  }, [layers]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const updateWidth = () => {
      const w = el.getBoundingClientRect().width;
      if (w > 0) setContainerWidth(w);
    };
    updateWidth();
    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const orderedFrontToBack = layers;

  return (
    <div
      ref={containerRef}
      style={{ backgroundColor: bgColor || '#040D3A', containerType: 'inline-size' }}
      className={`relative overflow-hidden select-none ${
        fillContainer ? 'h-full w-full' : `w-full ${FORMAT_ASPECT_CLASS[format]}`
      } ${className}`}
    >
      {orderedFrontToBack.map((layer, index) => {
        if (!layer.visible) return null;
        const zIndex = orderedFrontToBack.length - index;
        const isSelected = interactive && selectedLayerId === layer.id;

        if (layer.type === 'image') {
          const src = resolveImageUrl(layer.assetKey, layer.updatedAt, layer.id);
          if (!src) return null;
          const canvasRatio = format === '16:9' ? 16 / 9 : format === '9:16' ? 9 / 16 : 1;
          const hasNaturalDims = layer.naturalWidth > 0 && layer.naturalHeight > 0;
          const imgRatio = hasNaturalDims ? layer.naturalWidth / layer.naturalHeight : canvasRatio;
          const wPct = layer.scale;
          const hPct = wPct * (canvasRatio / imgRatio);
          const leftPct = layer.x - wPct / 2;
          const topPct = layer.y - hPct / 2;
          // Evita que un ring-1 externo (-1px) sangre subpíxeles en los bordes cuando la imagen cubre todo el lienzo
          const coversFullCanvas =
            layer.rotation === 0 &&
            leftPct <= 0.35 &&
            topPct <= 0.35 &&
            leftPct + wPct >= 99.65 &&
            topPct + hPct >= 99.65;
          const useDirectBox = layer.rotation === 0 && hasNaturalDims;

          return (
            <div
              key={layer.id}
              data-layer-id={layer.id}
              style={
                useDirectBox
                  ? {
                      zIndex,
                      left: `${leftPct}%`,
                      top: `${topPct}%`,
                      width: `${wPct}%`,
                      opacity: layer.opacity / 100,
                    }
                  : {
                      zIndex,
                      left: `${layer.x}%`,
                      top: `${layer.y}%`,
                      width: `${layer.scale}%`,
                      opacity: layer.opacity / 100,
                      transform: `translate(-50%, -50%) rotate(${layer.rotation}deg)`,
                    }
              }
              className={`absolute ${
                interactive ? 'pointer-events-auto cursor-grab active:cursor-grabbing' : 'pointer-events-none'
              }`}
            >
              <img
                src={src}
                alt={layer.name}
                draggable={false}
                className="pointer-events-none block h-auto w-full select-none"
              />
              {isSelected && renderSelectionBox(layer.id, coversFullCanvas, 1)}
            </div>
          );
        }

        const resolvedText = dynamicContext ? resolveDynamicTemplate(layer.text, dynamicContext) : layer.text;
        const fontSizePx = (layer.fontSizePct / 100) * containerWidth;
        const letterSpacingPx = (layer.letterSpacing / 1000) * containerWidth;
        const strokePx = layer.strokeWidth > 0 ? (layer.strokeWidth / 500) * containerWidth : 0;
        const maxWidthPx = (layer.maxWidthPct / 100) * containerWidth;
        const effectiveOutline = resolveEffectiveOutlineMode(layer.fontFamily, layer.outlineMode);

        const textInvScale = 100 / Math.max(10, layer.scale);

        return (
          <div
            key={layer.id}
            data-layer-id={layer.id}
            style={{
              zIndex,
              left: `${layer.x}%`,
              top: `${layer.y}%`,
              opacity: layer.opacity / 100,
              transform: `translate(-50%, -50%) scale(${layer.scale / 100}) rotate(${layer.rotation}deg)`,
            }}
            className={`absolute ${
              interactive ? 'pointer-events-auto cursor-grab active:cursor-grabbing' : 'pointer-events-none'
            }`}
          >
            <div className="pointer-events-none">
              <OutlinedTextBlock
                text={resolvedText}
                fontFamily={layer.fontFamily}
                fontWeight={layer.fontWeight}
                italic={layer.italic}
                fontSizePx={fontSizePx}
                lineHeight={layer.lineHeight}
                letterSpacingPx={letterSpacingPx}
                maxWidthPx={maxWidthPx}
                align={layer.align}
                color={layer.color}
                strokeWidthPx={strokePx}
                strokeColor={layer.strokeColor}
                outlineMode={effectiveOutline}
                shadowEnabled={layer.shadowEnabled}
                shadowColor={layer.shadowColor}
                shadowDirection={layer.shadowDirection}
                shadowSize={layer.shadowSize}
              />
            </div>
            {isSelected && renderSelectionBox(layer.id, false, textInvScale)}
          </div>
        );
      })}
    </div>
  );
}
