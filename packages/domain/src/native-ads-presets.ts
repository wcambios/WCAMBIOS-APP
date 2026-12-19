import type { CountryCode } from './countries.ts';
import type { AdCampaign, CreativeLayer, CreativeTextLayer } from './creative-schemas.ts';

const PAGE_EMU = 42_862_500;
const BASE_PX = 1080;

const RATE_Y_EMUS = [8127339, 12949895, 17766639, 22577571, 27410459, 32222683, 37039427];

function emuCenterPct(start: number, size: number): number {
  return Number((((start + size / 2) / PAGE_EMU) * 100).toFixed(2));
}

function emuWidthPct(size: number): number {
  return Number(((size / PAGE_EMU) * 100).toFixed(2));
}

function pxToPct(fontSizePx: number): number {
  return Number(((fontSizePx / BASE_PX) * 100).toFixed(2));
}

function makeNativeTextLayer(
  id: string,
  name: string,
  text: string,
  xEmu: number,
  yEmu: number,
  wEmu: number,
  hEmu: number,
  opts: {
    fontSizePx: number;
    fontWeight?: number;
    align?: 'left' | 'center' | 'right';
    lineHeight?: number;
  },
): CreativeTextLayer {
  return {
    id,
    type: 'text',
    name,
    text,
    fontFamily: 'Montserrat',
    fontWeight: opts.fontWeight ?? 800,
    italic: false,
    fontSizePct: pxToPct(opts.fontSizePx),
    align: opts.align ?? 'left',
    color: '#FFFFFF',
    strokeColor: '#000000',
    strokeWidth: 0,
    shadowEnabled: true,
    shadowColor: '#000000',
    lineHeight: opts.lineHeight ?? 1.18,
    letterSpacing: 0,
    maxWidthPct: emuWidthPct(wEmu),
    x: emuCenterPct(xEmu, wEmu),
    y: emuCenterPct(yEmu, hEmu),
    scale: 100,
    rotation: 0,
    opacity: 100,
    visible: true,
  };
}

function makeBgImageLayer(id: string, name: string, templatePath: string): CreativeLayer {
  return {
    id,
    type: 'image',
    name,
    assetKey: templatePath,
    updatedAt: 0,
    naturalWidth: 1080,
    naturalHeight: 1080,
    x: 50,
    y: 50,
    scale: 100,
    rotation: 0,
    opacity: 100,
    visible: true,
  };
}

const COUNTRY_CONFIGS: Array<{
  id: string;
  origin: 'CL' | 'VE' | 'CO' | 'PE';
  title: string;
  template: string;
  dests: CountryCode[];
}> = [
  { id: 'native-chile', origin: 'CL', title: 'Enviando desde Chile', template: '/flyer-templates/CHILE.png', dests: ['VE', 'CO', 'PE', 'AR', 'EC', 'US', 'PA'] },
  { id: 'native-venezuela', origin: 'VE', title: 'Enviando desde Venezuela', template: '/flyer-templates/VENEZUELA.png', dests: ['CL', 'CO', 'PE', 'AR', 'EC', 'US', 'PA'] },
  { id: 'native-colombia', origin: 'CO', title: 'Enviando desde Colombia', template: '/flyer-templates/COLOMBIA.png', dests: ['VE', 'CL', 'PE', 'AR', 'EC', 'US', 'PA'] },
  { id: 'native-peru', origin: 'PE', title: 'Enviando desde Perú', template: '/flyer-templates/PERU.png', dests: ['VE', 'CL', 'CO', 'AR', 'EC', 'US', 'PA'] },
];

/**
 * Construye los 6 diseños nativos como campañas multicapa editables con tokens dinámicos en vivo
 * para precargar en "Publicidades Creadas" del Gestor de Publicidad.
 */
export function buildDefaultNativeAdCampaigns(now = Date.now()): AdCampaign[] {
  const campaigns: AdCampaign[] = COUNTRY_CONFIGS.map((cfg, idx) => {
    const isChile = cfg.origin === 'CL';
    const note1X = isChile ? 15338775 : 16087650;
    const note1Y = isChile ? 28478475 : 297650;
    const note2X = isChile ? 15338775 : 16087650;
    const note2Y = isChile ? 34083775 : 5902950;

    // La última capa es el fondo; los textos quedan arriba (índice menor = frente)
    const layers: CreativeLayer[] = [
      makeNativeTextLayer(`${cfg.id}-title`, 'Título Día', '{{DATE:CL_TITLE}}', 627505, 275494, 20446500, 2279100, {
        fontSizePx: 50,
        fontWeight: 900,
      }),
      makeNativeTextLayer(`${cfg.id}-date`, 'Fecha Chile', '{{DATE:CL_SHORT}}', 621155, 3498062, 15237900, 1717200, {
        fontSizePx: 42,
      }),
      ...cfg.dests.map((dest, dIdx) =>
        makeNativeTextLayer(
          `${cfg.id}-rate-${dest}`,
          `Tasa ${cfg.origin}→${dest}`,
          `{{RATE:${cfg.origin}_${dest}}}`,
          820000,
          RATE_Y_EMUS[dIdx],
          13259400,
          2200000,
          { fontSizePx: 48 },
        ),
      ),
      makeNativeTextLayer(`${cfg.id}-note1`, 'Nota 1', `{{NOTE:${cfg.origin}_1}}`, note1X, note1Y, 26481900, 4347600, {
        fontSizePx: 25,
        lineHeight: 1.32,
      }),
      makeNativeTextLayer(`${cfg.id}-note2`, 'Nota 2', `{{NOTE:${cfg.origin}_2}}`, note2X, note2Y, 26481900, 4347600, {
        fontSizePx: 25,
        lineHeight: 1.32,
      }),
      makeBgImageLayer(`${cfg.id}-bg`, `Plantilla ${cfg.origin}`, cfg.template),
    ];

    return {
      id: cfg.id,
      title: cfg.title,
      format: '1:1',
      bgColor: '#06154F',
      grid: { vertical: 3, horizontal: 3 },
      layers,
      showAdmin: true,
      showClient: true,
      sortOrder: idx,
      renderUpdatedAt: 0,
      renderSizeBytes: 0,
      createdAt: now,
      updatedAt: now,
    };
  });

  // 5. Tasas a Venezuela
  campaigns.push({
    id: 'native-a-venezuela',
    title: 'Tasas a Venezuela',
    format: '1:1',
    bgColor: '#06154F',
    grid: { vertical: 3, horizontal: 3 },
    layers: [
      makeNativeTextLayer('a-ve-date', 'Fecha Chile', '{{DATE:CL_SHORT}}', 475927, 632043, 15000000, 1717200, {
        fontSizePx: 40,
      }),
      makeNativeTextLayer('a-ve-co-lbl', 'Etiqueta CO', 'COLOMBIA A VENEZUELA', 0, 14409425, 14282100, 2200000, {
        fontSizePx: 26,
        align: 'center',
      }),
      makeNativeTextLayer('a-ve-co-rate', 'Tasa CO→VE', '{{RATE:CO_VE}}', 0, 18295625, 14282100, 2581800, {
        fontSizePx: 56,
        fontWeight: 900,
        align: 'center',
      }),
      makeNativeTextLayer('a-ve-cl-lbl', 'Etiqueta CL', 'CHILE A VENEZUELA', 14290200, 14409425, 14282100, 2200000, {
        fontSizePx: 26,
        align: 'center',
      }),
      makeNativeTextLayer('a-ve-cl-rate', 'Tasa CL→VE', '{{RATE:CL_VE}}', 14290200, 18295625, 14282100, 2581800, {
        fontSizePx: 56,
        fontWeight: 900,
        align: 'center',
      }),
      makeNativeTextLayer('a-ve-pe-lbl', 'Etiqueta PE', 'PERÚ A VENEZUELA', 28572300, 14409425, 14282100, 2200000, {
        fontSizePx: 26,
        align: 'center',
      }),
      makeNativeTextLayer('a-ve-pe-rate', 'Tasa PE→VE', '{{RATE:PE_VE}}', 28572300, 18295625, 14282100, 2581800, {
        fontSizePx: 56,
        fontWeight: 900,
        align: 'center',
      }),
      makeBgImageLayer('a-ve-bg', 'Plantilla Tasas VE', '/flyer-templates/PUBLICIDAD_A_VENEZUELA.png'),
    ],
    showAdmin: true,
    showClient: true,
    sortOrder: 4,
    renderUpdatedAt: 0,
    renderSizeBytes: 0,
    createdAt: now,
    updatedAt: now,
  });

  // 6. Recarga celular Chile a Venezuela
  campaigns.push({
    id: 'native-recarga-venezuela',
    title: 'Recarga celular Chile a Venezuela',
    format: '1:1',
    bgColor: '#06154F',
    grid: { vertical: 3, horizontal: 3 },
    layers: [
      makeNativeTextLayer('rec-date', 'Fecha Chile', '{{DATE:CL_SHORT}}', 26962377, 37798518, 15000000, 1717200, {
        fontSizePx: 40,
      }),
      makeNativeTextLayer(
        'rec-movistar',
        'Movistar',
        'BS  -  CLP\n{{RECHARGE:MOVISTAR_COMPACT}}',
        0,
        18295625,
        14282100,
        14173200,
        { fontSizePx: 29, align: 'center', lineHeight: 1.86 },
      ),
      makeNativeTextLayer(
        'rec-digitel',
        'Digitel',
        'BS  -  CLP\n{{RECHARGE:DIGITEL_COMPACT}}',
        14290200,
        18295625,
        14282100,
        14173200,
        { fontSizePx: 29, align: 'center', lineHeight: 1.86 },
      ),
      makeNativeTextLayer(
        'rec-movilnet',
        'Movilnet',
        'BS  -  CLP\n{{RECHARGE:MOVILNET_COMPACT}}',
        28572300,
        18295625,
        14282100,
        14173200,
        { fontSizePx: 29, align: 'center', lineHeight: 1.86 },
      ),
      makeBgImageLayer('rec-bg', 'Plantilla Recargas', '/flyer-templates/RECARGA_CELULAR_VENEZUELA.png'),
    ],
    showAdmin: true,
    showClient: true,
    sortOrder: 5,
    renderUpdatedAt: 0,
    renderSizeBytes: 0,
    createdAt: now,
    updatedAt: now,
  });

  return campaigns;
}
