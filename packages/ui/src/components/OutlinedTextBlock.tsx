import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  computeShadowMetrics,
  measureNormalTextVerticalMargins,
  renderTextBlockToCanvas,
  type TextBlockCanvasStyle,
} from '../utils/compositeRenderer.ts';
import { ensureAdvertisingFontsReady } from '../utils/fontsLoader.ts';

export interface OutlinedTextBlockProps extends TextBlockCanvasStyle {
  /** 'rounded' (Canvas 2D Retina detrás del relleno) o 'normal' (-webkit-text-stroke CSS original). */
  outlineMode?: 'normal' | 'rounded';
  /** Ajusta al ancho disponible en vistas previas estrechas (ej. modal de texto). */
  responsiveFit?: boolean;
  className?: string;
}

/**
 * Renderizador dual de bloques de texto publicitario:
 * - 'rounded': Canvas 2D Retina (≥2×) con `strokeText` redondeado detrás de `fillText`.
 * - 'normal': Texto HTML clásico con `-webkit-text-stroke` original.
 */
export function OutlinedTextBlock({
  text,
  fontFamily,
  fontWeight,
  italic = false,
  fontSizePx,
  lineHeight,
  letterSpacingPx,
  maxWidthPx,
  align,
  color,
  strokeWidthPx,
  strokeColor,
  outlineMode = 'rounded',
  shadowEnabled = false,
  shadowColor,
  shadowDirection = 'bc',
  shadowSize = 2,
  responsiveFit = false,
  className = '',
}: OutlinedTextBlockProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [fontTick, setFontTick] = useState(0);
  const isNormal = outlineMode === 'normal';

  useEffect(() => {
    let active = true;
    void ensureAdvertisingFontsReady([{ family: fontFamily, weight: fontWeight, italic }]).then(
      () => {
        if (active) setFontTick((t) => t + 1);
      },
    );

    if (typeof document === 'undefined' || !('fonts' in document)) {
      return () => {
        active = false;
      };
    }

    const handleLoaded = () => {
      if (active) setFontTick((t) => t + 1);
    };
    document.fonts.addEventListener?.('loadingdone', handleLoaded);
    return () => {
      active = false;
      document.fonts.removeEventListener?.('loadingdone', handleLoaded);
    };
  }, [fontFamily, fontWeight, italic]);

  useLayoutEffect(() => {
    if (isNormal) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const metrics = renderTextBlockToCanvas(canvas, {
      text: text || ' ',
      fontFamily,
      fontWeight,
      italic,
      fontSizePx: Math.max(4, fontSizePx),
      lineHeight: Math.max(0.5, lineHeight),
      letterSpacingPx,
      maxWidthPx: Math.max(16, maxWidthPx),
      align,
      color,
      strokeWidthPx: Math.max(0, strokeWidthPx),
      strokeColor,
      outlineMode: 'rounded',
      shadowEnabled,
      shadowColor,
      shadowDirection,
      shadowSize,
    });
    if (!responsiveFit && wrapperRef.current && metrics.width > 0 && metrics.height > 0) {
      wrapperRef.current.style.width = `${metrics.width}px`;
      wrapperRef.current.style.height = `${metrics.height}px`;
    }
  }, [
    isNormal,
    responsiveFit,
    text,
    fontFamily,
    fontWeight,
    italic,
    fontSizePx,
    lineHeight,
    letterSpacingPx,
    maxWidthPx,
    align,
    color,
    strokeWidthPx,
    strokeColor,
    shadowEnabled,
    shadowColor,
    shadowDirection,
    shadowSize,
    fontTick,
  ]);

  if (isNormal) {
    const safeStroke = Math.max(0, strokeWidthPx);
    const safeFontPx = Math.max(4, fontSizePx);
    const safeLineHeight = Math.max(0.5, lineHeight);
    const vMargins = measureNormalTextVerticalMargins({
      text: text || ' ',
      fontFamily,
      fontWeight,
      italic,
      fontSizePx: safeFontPx,
      lineHeight: safeLineHeight,
      strokeWidthPx: safeStroke,
    });
    const shadowMetrics =
      shadowEnabled && shadowColor
        ? computeShadowMetrics(safeFontPx, shadowDirection, shadowSize)
        : null;
    const cssShadow =
      shadowMetrics && shadowColor && (shadowMetrics.blur > 0 || shadowMetrics.offsetX !== 0 || shadowMetrics.offsetY !== 0)
        ? `${shadowMetrics.offsetX.toFixed(2)}px ${shadowMetrics.offsetY.toFixed(2)}px ${shadowMetrics.blur.toFixed(2)}px ${
            shadowColor.length === 7 ? `${shadowColor}CC` : shadowColor
          }`
        : undefined;
    return (
      <div
        style={
          responsiveFit
            ? undefined
            : { paddingLeft: `${vMargins.padX}px`, paddingRight: `${vMargins.padX}px` }
        }
        className="flow-root overflow-visible"
      >
        <div
          style={{
            fontFamily: `"${fontFamily}", "Montserrat", sans-serif`,
            fontWeight,
            fontStyle: italic ? 'italic' : 'normal',
            fontSize: `${safeFontPx}px`,
            lineHeight: safeLineHeight,
            letterSpacing: `${letterSpacingPx}px`,
            textAlign: align,
            color,
            WebkitTextStroke: safeStroke > 0.05 ? `${safeStroke}px ${strokeColor}` : undefined,
            textShadow: cssShadow,
            marginTop: !responsiveFit && vMargins.marginTop ? `${vMargins.marginTop}px` : undefined,
            marginBottom:
              !responsiveFit && vMargins.marginBottom ? `${vMargins.marginBottom}px` : undefined,
            width: align === 'center' ? 'max-content' : `${Math.max(16, maxWidthPx)}px`,
            maxWidth: responsiveFit ? '100%' : `${Math.max(16, maxWidthPx)}px`,
          }}
          className={`whitespace-pre-wrap break-words ${className}`}
        >
          {text || ' '}
        </div>
      </div>
    );
  }

  if (responsiveFit) {
    return (
      <canvas
        ref={canvasRef}
        aria-label={text}
        className={`block h-auto max-w-full ${className}`}
      />
    );
  }

  return (
    <div ref={wrapperRef} className={`relative overflow-visible ${className}`}>
      <canvas
        ref={canvasRef}
        aria-label={text}
        className="pointer-events-none absolute top-1/2 left-1/2 block -translate-x-1/2 -translate-y-1/2"
      />
    </div>
  );
}
