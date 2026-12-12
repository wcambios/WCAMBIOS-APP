import type { FlyersPayloadData } from '../../types/admin.ts';

const PAGE_EMU = 42862500;
const SIZE = 1080;
const SCALE = SIZE / PAGE_EMU;

function px(emu: number): number {
  return Math.round(emu * SCALE);
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`No se pudo cargar plantilla: ${src}`));
    img.src = src;
  });
}

function drawBoxText(
  ctx: CanvasRenderingContext2D,
  text: string,
  xEmu: number,
  yEmu: number,
  wEmu: number,
  hEmu: number,
  options: {
    fontWeight?: number;
    fontSizePx: number;
    align?: CanvasTextAlign;
    lineHeightPx?: number;
    color?: string;
  },
) {
  const x = px(xEmu);
  const y = px(yEmu);
  const w = px(wEmu);
  const h = px(hEmu);
  const align = options.align || 'left';
  const weight = options.fontWeight || 800;

  ctx.save();
  ctx.font = `${weight} ${options.fontSizePx}px "Montserrat", system-ui, sans-serif`;
  ctx.fillStyle = options.color || '#FFFFFF';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.28)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 2;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';

  const anchorX = align === 'center' ? x + w / 2 : align === 'right' ? x + w : x;
  const lines = String(text || '').split('\n');
  const lineH = options.lineHeightPx || Math.round(options.fontSizePx * 1.18);
  const totalH = lines.length * lineH;
  const startY = y + h / 2 - totalH / 2 + lineH / 2;

  lines.forEach((line, idx) => {
    ctx.fillText(line.trimEnd(), anchorX, startY + idx * lineH, w);
  });
  ctx.restore();
}

const RATE_Y_EMUS = [8127339, 12949895, 17766639, 22577571, 27410459, 32222683, 37039427];

const COUNTRY_TEMPLATES: Record<'CL' | 'VE' | 'CO' | 'PE', string> = {
  CL: '/flyer-templates/CHILE.png',
  VE: '/flyer-templates/VENEZUELA.png',
  CO: '/flyer-templates/COLOMBIA.png',
  PE: '/flyer-templates/PERU.png',
};

export interface GeneratedFlyerItem {
  slug: string;
  title: string;
  blob: Blob;
  objectUrl: string;
}

async function renderToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('No se pudo exportar PNG del canvas'));
    }, 'image/png');
  });
}

export async function generateAllSixFlyers(data: FlyersPayloadData): Promise<GeneratedFlyerItem[]> {
  if (document.fonts?.load) {
    await Promise.all([
      document.fonts.load('700 32px Montserrat'),
      document.fonts.load('800 48px Montserrat'),
      document.fonts.load('900 56px Montserrat'),
    ]);
  }
  if (document.fonts?.ready) {
    await document.fonts.ready;
  }

  const results: GeneratedFlyerItem[] = [];
  const TITLE_MAP: Record<string, string> = {
    chile: 'Enviando desde Chile',
    venezuela: 'Enviando desde Venezuela',
    colombia: 'Enviando desde Colombia',
    peru: 'Enviando desde Perú',
    'a-venezuela': 'Tasas a Venezuela',
    'recarga-venezuela': 'Recarga celular Chile a Venezuela',
  };

  for (const cf of data.countryFlyers) {
    const canvas = document.createElement('canvas');
    canvas.width = SIZE;
    canvas.height = SIZE;
    const ctx = canvas.getContext('2d')!;
    const bg = await loadImage(COUNTRY_TEMPLATES[cf.originCode]);
    ctx.drawImage(bg, 0, 0, SIZE, SIZE);

    drawBoxText(ctx, data.title, 627505, 275494, 20446500, 2279100, {
      fontWeight: 900,
      fontSizePx: 50,
    });
    drawBoxText(ctx, data.dateLabel, 621155, 3498062, 15237900, 1717200, {
      fontWeight: 800,
      fontSizePx: 42,
    });

    cf.rates.forEach((r, idx) => {
      const yEmu = RATE_Y_EMUS[idx];
      if (!yEmu) return;
      drawBoxText(ctx, r.formattedRate, 820000, yEmu, 13259400, 2200000, {
        fontWeight: 800,
        fontSizePx: 48,
      });
    });

    const isChile = cf.originCode === 'CL';
    const note1X = isChile ? 15338775 : 16087650;
    const note1Y = isChile ? 28478475 : 297650;
    const note2X = isChile ? 15338775 : 16087650;
    const note2Y = isChile ? 34083775 : 5902950;

    drawBoxText(ctx, cf.noteBox1, note1X, note1Y, 26481900, 4347600, {
      fontWeight: 800,
      fontSizePx: 25,
      lineHeightPx: 33,
    });
    drawBoxText(ctx, cf.noteBox2, note2X, note2Y, 26481900, 4347600, {
      fontWeight: 800,
      fontSizePx: 25,
      lineHeightPx: 33,
    });

    const blob = await renderToBlob(canvas);
    results.push({
      slug: cf.slug,
      title: TITLE_MAP[cf.slug] || cf.slug,
      blob,
      objectUrl: URL.createObjectURL(blob),
    });
  }

  // Slide 5: Recarga Venezuela
  {
    const canvas = document.createElement('canvas');
    canvas.width = SIZE;
    canvas.height = SIZE;
    const ctx = canvas.getContext('2d')!;
    const bg = await loadImage('/flyer-templates/RECARGA_CELULAR_VENEZUELA.png');
    ctx.drawImage(bg, 0, 0, SIZE, SIZE);

    drawBoxText(ctx, data.dateLabel, 26962377, 37798518, 15000000, 1717200, {
      fontWeight: 800,
      fontSizePx: 40,
    });

    const cols: Array<{ x: number; text: string }> = [
      { x: 0, text: data.rechargeSlide.columns.MOVISTAR },
      { x: 14290200, text: data.rechargeSlide.columns.DIGITEL },
      { x: 28572300, text: data.rechargeSlide.columns.MOVILNET },
    ];
    for (const col of cols) {
      drawBoxText(ctx, col.text, col.x, 18295625, 14282100, 14173200, {
        fontWeight: 800,
        fontSizePx: 29,
        align: 'center',
        lineHeightPx: 54,
      });
    }

    const blob = await renderToBlob(canvas);
    results.push({
      slug: data.rechargeSlide.slug,
      title: TITLE_MAP[data.rechargeSlide.slug],
      blob,
      objectUrl: URL.createObjectURL(blob),
    });
  }

  // Slide 6: Publicidad a Venezuela
  {
    const canvas = document.createElement('canvas');
    canvas.width = SIZE;
    canvas.height = SIZE;
    const ctx = canvas.getContext('2d')!;
    const bg = await loadImage('/flyer-templates/PUBLICIDAD_A_VENEZUELA.png');
    ctx.drawImage(bg, 0, 0, SIZE, SIZE);

    drawBoxText(ctx, data.dateLabel, 475927, 632043, 15000000, 1717200, {
      fontWeight: 800,
      fontSizePx: 40,
    });

    const panels = [
      { x: 0, label: 'COLOMBIA A VENEZUELA', rate: data.aVenezuelaSlide.formatted.CO_VE },
      { x: 14290200, label: 'CHILE A VENEZUELA', rate: data.aVenezuelaSlide.formatted.CL_VE },
      { x: 28572300, label: 'PERÚ A VENEZUELA', rate: data.aVenezuelaSlide.formatted.PE_VE },
    ];
    for (const p of panels) {
      drawBoxText(ctx, p.label, p.x, 14409425, 14282100, 2200000, {
        fontWeight: 800,
        fontSizePx: 26,
        align: 'center',
      });
      drawBoxText(ctx, p.rate, p.x, 18295625, 14282100, 2581800, {
        fontWeight: 900,
        fontSizePx: 56,
        align: 'center',
      });
    }

    const blob = await renderToBlob(canvas);
    results.push({
      slug: data.aVenezuelaSlide.slug,
      title: TITLE_MAP[data.aVenezuelaSlide.slug],
      blob,
      objectUrl: URL.createObjectURL(blob),
    });
  }

  return results;
}
