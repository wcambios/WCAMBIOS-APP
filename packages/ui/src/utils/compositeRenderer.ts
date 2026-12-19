import {
  resolveDynamicTemplate,
  resolveEffectiveOutlineMode,
  type CreativeLayer,
  type CreativeTextLayer,
  type DynamicAdsContext,
} from '@wcambios/domain';
import { ensureAdvertisingFontsReady } from './fontsLoader.ts';

function loadCanvasImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`No se pudo cargar imagen: ${src}`));
    img.src = src;
  });
}

function wrapTextLine(
  ctx: CanvasRenderingContext2D,
  line: string,
  maxWidthPx: number,
  letterSpacingPx: number,
): string[] {
  if (!line) return [''];
  const words = line.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];

  const measureWithSpacing = (txt: string) =>
    ctx.measureText(txt).width + Math.max(0, txt.length - 1) * letterSpacingPx;

  const lines: string[] = [];
  let current = words[0];
  for (let i = 1; i < words.length; i += 1) {
    const candidate = `${current} ${words[i]}`;
    if (measureWithSpacing(candidate) <= maxWidthPx) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

function drawSpacedLine(
  ctx: CanvasRenderingContext2D,
  text: string,
  xStart: number,
  y: number,
  letterSpacingPx: number,
  mode: 'stroke' | 'fill',
  alignJustifyWidth?: number,
) {
  if (alignJustifyWidth !== undefined) {
    const words = text.split(/\s+/).filter(Boolean);
    if (words.length > 1) {
      const wordsWidth = words.reduce(
        (acc, w) => acc + ctx.measureText(w).width + Math.max(0, w.length - 1) * letterSpacingPx,
        0,
      );
      const gap = Math.max(0, (alignJustifyWidth - wordsWidth) / (words.length - 1));
      let cursor = xStart;
      for (const word of words) {
        drawSpacedLine(ctx, word, cursor, y, letterSpacingPx, mode);
        cursor +=
          ctx.measureText(word).width + Math.max(0, word.length - 1) * letterSpacingPx + gap;
      }
      return;
    }
  }

  if (Math.abs(letterSpacingPx) < 0.05) {
    if (mode === 'stroke') ctx.strokeText(text, xStart, y);
    else ctx.fillText(text, xStart, y);
    return;
  }

  let cursor = xStart;
  for (const ch of text) {
    if (mode === 'stroke') ctx.strokeText(ch, cursor, y);
    else ctx.fillText(ch, cursor, y);
    cursor += ctx.measureText(ch).width + letterSpacingPx;
  }
}

export type ShadowDirectionPoint = 'tl' | 'tc' | 'tr' | 'ml' | 'mc' | 'mr' | 'bl' | 'bc' | 'br';

// Calcula desplazamiento horizontal, vertical y desenfoque de sombra según dirección y tamaño
export function computeShadowMetrics(
  fontSizePx: number,
  shadowDirection?: ShadowDirectionPoint,
  shadowSize?: number,
): { offsetX: number; offsetY: number; blur: number } {
  const size = typeof shadowSize === 'number' && Number.isFinite(shadowSize) ? Math.max(0, shadowSize) : 2;
  if (size <= 0) {
    return { offsetX: 0, offsetY: 0, blur: 0 };
  }
  const dir: ShadowDirectionPoint = shadowDirection ?? 'bc';
  const dx = dir.endsWith('l') ? -1 : dir.endsWith('r') ? 1 : 0;
  const dy = dir.startsWith('t') ? -1 : dir.startsWith('b') ? 1 : 0;
  const factor = size / 2;
  const baseDist = Math.max(2, fontSizePx * 0.05) * factor;
  // Con dirección mc (centro exacto), proyecta halo uniforme sin sesgo lateral
  const blur =
    dx === 0 && dy === 0
      ? Math.max(4, fontSizePx * 0.16) * factor
      : Math.max(2, fontSizePx * 0.07) * size;
  return {
    offsetX: dx * baseDist,
    offsetY: dy * baseDist,
    blur,
  };
}

export interface TextBlockCanvasStyle {
  text: string;
  fontFamily: string;
  fontWeight: number;
  italic?: boolean;
  fontSizePx: number;
  lineHeight: number;
  letterSpacingPx: number;
  maxWidthPx: number;
  align: 'left' | 'center' | 'right' | 'justify';
  color: string;
  strokeWidthPx: number;
  strokeColor: string;
  outlineMode?: 'normal' | 'rounded';
  shadowEnabled?: boolean;
  shadowColor?: string;
  shadowDirection?: ShadowDirectionPoint;
  shadowSize?: number;
}

interface ComputedTextLayout {
  fontDecl: string;
  wrappedLines: string[];
  measuredWidths: number[];
  boxWidth: number;
  contentWidth: number;
  lineHeightPx: number;
  totalHeight: number;
}

function buildCanvasFontDecl(style: Pick<TextBlockCanvasStyle, 'italic' | 'fontWeight' | 'fontSizePx' | 'fontFamily'>): string {
  return `${style.italic ? 'italic ' : ''}${style.fontWeight} ${style.fontSizePx}px "${style.fontFamily}", "Montserrat", sans-serif`;
}

function computeTextBlockLayout(
  ctx: CanvasRenderingContext2D,
  style: TextBlockCanvasStyle,
): ComputedTextLayout {
  const fontDecl = buildCanvasFontDecl(style);
  ctx.font = fontDecl;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  const safeMaxWidth = Math.max(12, style.maxWidthPx);
  const wrappedLines = style.text
    .split('\n')
    .flatMap((paragraph) => wrapTextLine(ctx, paragraph, safeMaxWidth, style.letterSpacingPx));

  const measureLine = (txt: string) =>
    ctx.measureText(txt).width + Math.max(0, txt.length - 1) * style.letterSpacingPx;

  const measuredWidths = wrappedLines.map(measureLine);
  const maxLineWidth = Math.max(1, ...measuredWidths);
  const boxWidth =
    style.align === 'center' ? Math.min(safeMaxWidth, maxLineWidth) : safeMaxWidth;
  const contentWidth = Math.max(boxWidth, maxLineWidth);
  const lineHeightPx = style.fontSizePx * style.lineHeight;
  const totalHeight = Math.max(lineHeightPx, wrappedLines.length * lineHeightPx);

  return {
    fontDecl,
    wrappedLines,
    measuredWidths,
    boxWidth,
    contentWidth,
    lineHeightPx,
    totalHeight,
  };
}

function drawLinesPass(
  ctx: CanvasRenderingContext2D,
  layout: ComputedTextLayout,
  style: TextBlockCanvasStyle,
  mode: 'stroke' | 'fill',
): void {
  const { wrappedLines, measuredWidths, boxWidth, lineHeightPx, totalHeight } = layout;
  wrappedLines.forEach((line, idx) => {
    const lineY = -totalHeight / 2 + (idx + 0.5) * lineHeightPx;
    const lw = measuredWidths[idx];
    let xStart = -boxWidth / 2;
    if (style.align === 'center') xStart = -lw / 2;
    else if (style.align === 'right') xStart = boxWidth / 2 - lw;

    const isLastOfParagraph =
      idx === wrappedLines.length - 1 || wrappedLines[idx + 1] === '';
    const justifyWidth =
      style.align === 'justify' && !isLastOfParagraph ? boxWidth : undefined;

    drawSpacedLine(ctx, line, xStart, lineY, style.letterSpacingPx, mode, justifyWidth);
  });
}

function paintTextBlockAtOrigin(
  ctx: CanvasRenderingContext2D,
  layout: ComputedTextLayout,
  style: TextBlockCanvasStyle,
): void {
  ctx.font = layout.fontDecl;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  const hasStroke = style.strokeWidthPx > 0.05;
  const isNormal = style.outlineMode === 'normal';

  const applyShadow = () => {
    if (style.shadowEnabled && style.shadowColor) {
      const m = computeShadowMetrics(style.fontSizePx, style.shadowDirection, style.shadowSize);
      ctx.shadowColor = style.shadowColor.length === 7 ? `${style.shadowColor}CC` : style.shadowColor;
      ctx.shadowBlur = m.blur;
      ctx.shadowOffsetX = m.offsetX;
      ctx.shadowOffsetY = m.offsetY;
    }
  };

  if (isNormal) {
    // Modo Normal original: relleno primero y trazo estándar encima (-webkit-text-stroke equivalente)
    ctx.save();
    applyShadow();
    ctx.fillStyle = style.color;
    drawLinesPass(ctx, layout, style, 'fill');
    ctx.restore();

    if (hasStroke) {
      ctx.save();
      ctx.strokeStyle = style.strokeColor;
      ctx.lineWidth = style.strokeWidthPx;
      ctx.lineJoin = 'miter';
      ctx.miterLimit = 10;
      drawLinesPass(ctx, layout, style, 'stroke');
      ctx.restore();
    }
    return;
  }

  // Modo Redondeado: contorno detrás del relleno con uniones redondeadas para evitar picos/cruces en variable fonts
  if (hasStroke) {
    ctx.save();
    applyShadow();
    ctx.strokeStyle = style.strokeColor;
    ctx.lineWidth = style.strokeWidthPx * 2;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.miterLimit = 2;
    drawLinesPass(ctx, layout, style, 'stroke');
    ctx.restore();
  }

  ctx.save();
  if (!hasStroke) applyShadow();
  ctx.fillStyle = style.color;
  drawLinesPass(ctx, layout, style, 'fill');
  ctx.restore();
}

let sharedMeasureCtx: CanvasRenderingContext2D | null | undefined;
function getMeasureCtx(): CanvasRenderingContext2D | null {
  if (sharedMeasureCtx !== undefined) return sharedMeasureCtx;
  if (typeof document === 'undefined') {
    sharedMeasureCtx = null;
    return null;
  }
  sharedMeasureCtx = document.createElement('canvas').getContext('2d');
  return sharedMeasureCtx;
}

/**
 * Calcula márgenes laterales y recorte vertical simétrico para modo HTML ('normal'),
 * dejando la misma separación mínima arriba y abajo que a los lados alrededor de las letras.
 */
export function measureNormalTextVerticalMargins(params: {
  text: string;
  fontFamily: string;
  fontWeight: number;
  italic?: boolean;
  fontSizePx: number;
  lineHeight: number;
  strokeWidthPx: number;
}): { padX: number; marginTop: number; marginBottom: number } {
  const safeStroke = Math.max(0, params.strokeWidthPx);
  const basePad = Math.max(2, Math.ceil(safeStroke + params.fontSizePx * 0.14));
  const ctx = getMeasureCtx();
  if (!ctx) {
    return { padX: basePad, marginTop: 0, marginBottom: 0 };
  }
  ctx.font = buildCanvasFontDecl(params);
  const lines = (params.text || ' ').split('\n');
  const firstSample = (lines[0] ?? 'M').trim() ? lines[0]! : 'M';
  const lastSample = (lines[lines.length - 1] ?? 'M').trim() ? lines[lines.length - 1]! : 'M';
  const mFirst = ctx.measureText(firstSample);
  const mLast = ctx.measureText(lastSample);
  const fAsc =
    typeof mFirst.fontBoundingBoxAscent === 'number' && mFirst.fontBoundingBoxAscent > 0
      ? mFirst.fontBoundingBoxAscent
      : params.fontSizePx * 0.88;
  const fDesc =
    typeof mLast.fontBoundingBoxDescent === 'number' && mLast.fontBoundingBoxDescent > 0
      ? mLast.fontBoundingBoxDescent
      : params.fontSizePx * 0.25;
  const aAsc =
    typeof mFirst.actualBoundingBoxAscent === 'number' && mFirst.actualBoundingBoxAscent > 0
      ? mFirst.actualBoundingBoxAscent
      : params.fontSizePx * 0.72;
  const aDesc =
    typeof mLast.actualBoundingBoxDescent === 'number' && mLast.actualBoundingBoxDescent >= 0
      ? mLast.actualBoundingBoxDescent
      : 0;

  const lineH = Math.max(4, params.fontSizePx * Math.max(0.6, params.lineHeight));
  const halfLeading = (lineH - (fAsc + fDesc)) / 2;
  const emptyTop = halfLeading + Math.max(0, fAsc - aAsc);
  const emptyBottom = halfLeading + Math.max(0, fDesc - aDesc);
  const symTrim = Math.max(0, Math.min(emptyTop, emptyBottom) - basePad);
  const neg = symTrim > 0 ? -Number(symTrim.toFixed(2)) : 0;
  return {
    padX: basePad,
    marginTop: neg,
    marginBottom: neg,
  };
}

/**
 * Renderiza un bloque de texto en un <canvas> Retina (2× o dpr del dispositivo)
 * usando el mismo núcleo Canvas 2D con caja ajustada simétricamente al contorno real de la tinta.
 */
export function renderTextBlockToCanvas(
  canvas: HTMLCanvasElement,
  style: TextBlockCanvasStyle,
  dpr?: number,
): { width: number; height: number; canvasWidth: number; canvasHeight: number } {
  const ctx = canvas.getContext('2d');
  if (!ctx) return { width: 0, height: 0, canvasWidth: 0, canvasHeight: 0 };

  const layout = computeTextBlockLayout(ctx, style);
  ctx.font = layout.fontDecl;
  ctx.textBaseline = 'middle';
  const firstSample = (layout.wrappedLines[0] ?? 'M').trim() ? layout.wrappedLines[0]! : 'M';
  const lastSample =
    (layout.wrappedLines[layout.wrappedLines.length - 1] ?? 'M').trim()
      ? layout.wrappedLines[layout.wrappedLines.length - 1]!
      : 'M';
  const mFirst = ctx.measureText(firstSample);
  const mLast = ctx.measureText(lastSample);
  const firstAsc =
    mFirst.actualBoundingBoxAscent > 0 ? mFirst.actualBoundingBoxAscent : style.fontSizePx * 0.42;
  const lastDesc =
    mLast.actualBoundingBoxDescent > 0 ? mLast.actualBoundingBoxDescent : style.fontSizePx * 0.28;
  const firstLineCenterY = -layout.totalHeight / 2 + 0.5 * layout.lineHeightPx;
  const lastLineCenterY =
    -layout.totalHeight / 2 + (layout.wrappedLines.length - 0.5) * layout.lineHeightPx;
  const tightHalfH = Math.max(
    4,
    Math.abs(firstLineCenterY - firstAsc),
    Math.abs(lastLineCenterY + lastDesc),
  );

  // Separación mínima uniforme en los 4 lados alrededor de letras y contorno
  const basePad = Math.max(2, Math.ceil(style.strokeWidthPx + style.fontSizePx * 0.14));
  const tightWidth = Math.max(2, Math.ceil(layout.contentWidth + basePad * 2));
  const tightHeight = Math.max(2, Math.ceil(tightHalfH * 2 + basePad * 2));

  const shadowMetrics = style.shadowEnabled
    ? computeShadowMetrics(style.fontSizePx, style.shadowDirection, style.shadowSize)
    : { offsetX: 0, offsetY: 0, blur: 0 };
  const shadowReachX = Math.abs(shadowMetrics.offsetX) + shadowMetrics.blur;
  const shadowReachY = Math.abs(shadowMetrics.offsetY) + shadowMetrics.blur;
  const padX = Math.max(basePad, Math.ceil(style.strokeWidthPx + shadowReachX + basePad * 0.5));
  const padY = Math.max(basePad, Math.ceil(style.strokeWidthPx + shadowReachY + basePad * 0.5));

  const logicalW = Math.max(tightWidth, Math.ceil(layout.contentWidth + padX * 2));
  const logicalH = Math.max(tightHeight, Math.ceil(tightHalfH * 2 + padY * 2));
  const ratio = dpr ?? (typeof window !== 'undefined' ? Math.max(2, window.devicePixelRatio || 2) : 2);

  canvas.width = Math.ceil(logicalW * ratio);
  canvas.height = Math.ceil(logicalH * ratio);
  canvas.style.width = `${logicalW}px`;
  canvas.style.height = `${logicalH}px`;

  ctx.save();
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, logicalW, logicalH);
  ctx.translate(logicalW / 2, logicalH / 2);
  paintTextBlockAtOrigin(ctx, layout, style);
  ctx.restore();

  return { width: tightWidth, height: tightHeight, canvasWidth: logicalW, canvasHeight: logicalH };
}

function drawTextLayer(
  ctx: CanvasRenderingContext2D,
  layer: CreativeTextLayer,
  canvasW: number,
  canvasH: number,
  dynamicContext?: DynamicAdsContext,
) {
  const rawText = dynamicContext ? resolveDynamicTemplate(layer.text, dynamicContext) : layer.text;
  if (!rawText.trim()) return;

  const style: TextBlockCanvasStyle = {
    text: rawText,
    fontFamily: layer.fontFamily,
    fontWeight: layer.fontWeight,
    italic: layer.italic,
    fontSizePx: (layer.fontSizePct / 100) * canvasW,
    lineHeight: layer.lineHeight,
    letterSpacingPx: (layer.letterSpacing / 1000) * canvasW,
    maxWidthPx: (layer.maxWidthPct / 100) * canvasW,
    align: layer.align,
    color: layer.color,
    strokeWidthPx: layer.strokeWidth > 0 ? (layer.strokeWidth / 500) * canvasW : 0,
    strokeColor: layer.strokeColor,
    outlineMode: resolveEffectiveOutlineMode(layer.fontFamily, layer.outlineMode),
    shadowEnabled: layer.shadowEnabled,
    shadowColor: layer.shadowColor,
    shadowDirection: layer.shadowDirection,
    shadowSize: layer.shadowSize,
  };

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, layer.opacity / 100));
  ctx.translate((layer.x / 100) * canvasW, (layer.y / 100) * canvasH);
  ctx.rotate((layer.rotation * Math.PI) / 180);
  const scaleFactor = layer.scale / 100;
  ctx.scale(scaleFactor, scaleFactor);

  const layout = computeTextBlockLayout(ctx, style);
  paintTextBlockAtOrigin(ctx, layout, style);

  ctx.restore();
}

export interface CompositeRenderOptions {
  width: number;
  height: number;
  bgColor: string;
  layers: CreativeLayer[];
  resolveImageUrl: (assetKey: string, updatedAt: number) => string;
  dynamicContext?: DynamicAdsContext;
  mimeType?: 'image/webp' | 'image/png';
  quality?: number;
}

/** Renderiza una composición multicapa en alta definición respetando el orden frontal→fondo. */
export async function renderCompositionToBlob(opts: CompositeRenderOptions): Promise<Blob> {
  const {
    width,
    height,
    bgColor,
    layers,
    resolveImageUrl,
    dynamicContext,
    mimeType = 'image/png',
    quality = 0.96,
  } = opts;

  const visibleLayers = layers.filter((l) => l.visible);
  const textLayers = visibleLayers.filter((l): l is CreativeTextLayer => l.type === 'text');
  await ensureAdvertisingFontsReady(
    textLayers.map((t) => ({ family: t.fontFamily, weight: t.fontWeight, italic: t.italic })),
  );

  // Precargar todas las imágenes en paralelo antes de pintar en orden Z
  const imageEntries = await Promise.all(
    visibleLayers.map(async (layer) => {
      if (layer.type !== 'image') return [layer.id, null] as const;
      const src = resolveImageUrl(layer.assetKey, layer.updatedAt);
      if (!src) return [layer.id, null] as const;
      const img = await loadCanvasImage(src);
      return [layer.id, img] as const;
    }),
  );
  const imageMap = new Map(imageEntries);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Contexto Canvas no disponible');

  ctx.fillStyle = bgColor || '#040D3A';
  ctx.fillRect(0, 0, width, height);

  // La última capa de la lista se dibuja primero (fondo); la índice 0 queda encima de todo
  for (let i = visibleLayers.length - 1; i >= 0; i -= 1) {
    const layer = visibleLayers[i];
    if (layer.type === 'image') {
      const img = imageMap.get(layer.id);
      if (!img) continue;
      const drawW = (layer.scale / 100) * width;
      const drawH = drawW * (img.naturalHeight / img.naturalWidth);
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, layer.opacity / 100));
      ctx.translate((layer.x / 100) * width, (layer.y / 100) * height);
      ctx.rotate((layer.rotation * Math.PI) / 180);
      ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();
    } else {
      drawTextLayer(ctx, layer, width, height, dynamicContext);
    }
  }

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
          return;
        }
        canvas.toBlob(
          (fallback) => (fallback ? resolve(fallback) : reject(new Error('Error generando imagen compuesta'))),
          'image/png',
        );
      },
      mimeType,
      quality,
    );
  });
}
