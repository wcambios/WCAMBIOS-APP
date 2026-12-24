import { z } from 'zod';

/** Catálogo de las 20 fuentes publicitarias soportadas en el editor de Splash y Publicidad. */
export const ADVERTISING_FONTS = [
  { family: 'Montserrat', category: 'Sans Geométrica', weights: [100, 200, 300, 400, 500, 600, 700, 800, 900], italic: true },
  { family: 'Poppins', category: 'Sans Moderna', weights: [300, 400, 500, 600, 700, 800, 900], italic: true },
  { family: 'Bebas Neue', category: 'Display Condensada', weights: [400], italic: false },
  { family: 'Oswald', category: 'Display Titular', weights: [300, 400, 500, 600, 700], italic: false },
  { family: 'Anton', category: 'Impacto Grueso', weights: [400], italic: false },
  { family: 'Playfair Display', category: 'Editorial Serif', weights: [400, 500, 600, 700, 800, 900], italic: true },
  { family: 'Roboto', category: 'Sans UI', weights: [300, 400, 500, 700, 900], italic: true },
  { family: 'Inter', category: 'Sans Digital', weights: [300, 400, 500, 600, 700, 800, 900], italic: true },
  { family: 'Lato', category: 'Sans Humanista', weights: [300, 400, 700, 900], italic: true },
  { family: 'Raleway', category: 'Elegante Fina', weights: [300, 400, 500, 600, 700, 800, 900], italic: true },
  { family: 'Merriweather', category: 'Serif Lectura', weights: [300, 400, 700, 900], italic: true },
  { family: 'Rubik', category: 'Redondeada', weights: [300, 400, 500, 600, 700, 800, 900], italic: true },
  { family: 'Nunito', category: 'Amigable', weights: [300, 400, 600, 700, 800, 900], italic: true },
  { family: 'Barlow Condensed', category: 'Cartel Deportivo', weights: [400, 500, 600, 700, 800, 900], italic: true },
  { family: 'DM Sans', category: 'Minimalista', weights: [400, 500, 700], italic: true },
  { family: 'Work Sans', category: 'Corporativa', weights: [300, 400, 500, 600, 700, 800, 900], italic: true },
  { family: 'Pacifico', category: 'Script Brush', weights: [400], italic: false },
  { family: 'Bangers', category: 'Cómic / Promo', weights: [400], italic: false },
  { family: 'Abril Fatface', category: 'Poster Clásico', weights: [400], italic: false },
  { family: 'Space Grotesk', category: 'Tech Fintech', weights: [300, 400, 500, 600, 700], italic: false },
] as const;

export const ADVERTISING_FONT_NAMES = ADVERTISING_FONTS.map((f) => f.family);

/** Etiquetas descriptivas completas para todos los grosores CSS/OpenType soportados (100–900). */
export const FONT_WEIGHT_LABELS: Record<number, string> = {
  100: 'Thin',
  200: 'Extra Light',
  300: 'Light',
  400: 'Normal',
  500: 'Medium',
  600: 'Semi Bold',
  700: 'Bold',
  800: 'Extra Bold',
  900: 'Black',
};

/**
 * Fuentes cuyo trazado variable/geométrico usa contorno Canvas 2D redondeado detrás del relleno
 * cuando el modo de borde es 'auto'. Las demás usan su borde normal (-webkit-text-stroke).
 */
export const ROUNDED_OUTLINE_FONTS: readonly string[] = [
  'Montserrat',
  'Playfair Display',
  'Roboto',
  'Inter',
  'Nunito',
  'DM Sans',
  'Pacifico',
  'Abril Fatface',
];

export const TextOutlineModeSchema = z.enum(['auto', 'normal', 'rounded']);
export type TextOutlineMode = z.infer<typeof TextOutlineModeSchema>;

export function resolveEffectiveOutlineMode(
  fontFamily: string,
  mode: TextOutlineMode = 'auto',
): 'normal' | 'rounded' {
  if (mode === 'normal' || mode === 'rounded') return mode;
  return ROUNDED_OUTLINE_FONTS.includes(fontFamily) ? 'rounded' : 'normal';
}

// Grilla personalizada sin límite rígido (permite ejes asimétricos, 0 para ocultar un eje y color opcional)
export const CreativeGridSchema = z.object({
  vertical: z.number().int().min(0).default(3),
  horizontal: z.number().int().min(0).default(3),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
});

export const ShadowDirectionSchema = z.enum(['tl', 'tc', 'tr', 'ml', 'mc', 'mr', 'bl', 'bc', 'br']);
export type ShadowDirection = z.infer<typeof ShadowDirectionSchema>;

export const TextAlignSchema = z.enum(['left', 'center', 'right', 'justify']);

const BaseLayerFields = {
  id: z.string().min(2).max(64),
  name: z.string().min(1).max(80),
  x: z.number().min(-150).max(250).default(50),
  y: z.number().min(-150).max(250).default(50),
  scale: z.number().min(1).max(500).default(100),
  rotation: z.number().min(-360).max(360).default(0),
  opacity: z.number().min(0).max(100).default(100),
  visible: z.boolean().default(true),
};

export const CreativeImageLayerSchema = z.object({
  ...BaseLayerFields,
  type: z.literal('image'),
  assetKey: z.string().max(80).default(''),
  updatedAt: z.number().nonnegative().default(0),
  naturalWidth: z.number().positive().default(1080),
  naturalHeight: z.number().positive().default(1080),
});

export const CreativeTextLayerSchema = z.object({
  ...BaseLayerFields,
  type: z.literal('text'),
  text: z.string().max(1500).default('Nuevo texto'),
  fontFamily: z.string().min(1).max(60).default('Montserrat'),
  fontWeight: z.number().int().min(100).max(900).default(700),
  italic: z.boolean().default(false),
  fontSizePct: z.number().min(0.8).max(30).default(5),
  align: TextAlignSchema.default('center'),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#FFFFFF'),
  strokeColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#000000'),
  strokeWidth: z.number().min(0).max(20).default(0),
  shadowEnabled: z.boolean().default(true),
  shadowColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#000000'),
  shadowDirection: ShadowDirectionSchema.default('bc').optional(),
  shadowSize: z.number().min(0).max(20).default(2).optional(),
  lineHeight: z.number().min(0.5).max(3.5).default(1.15),
  letterSpacing: z.number().min(-5).max(30).default(0),
  maxWidthPct: z.number().min(10).max(100).default(90),
  outlineMode: TextOutlineModeSchema.default('auto').optional(),
});

export const CreativeLayerSchema = z.discriminatedUnion('type', [
  CreativeImageLayerSchema,
  CreativeTextLayerSchema,
]);

export const SplashViewportProjectSchema = z.object({
  bgColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#040D3A'),
  grid: CreativeGridSchema.default({ vertical: 3, horizontal: 3 }),
  layers: z.array(CreativeLayerSchema).max(40).default([]),
});

export const BrandSplashConfigSchema = z.object({
  version: z.literal(2).default(2),
  mobileRenderUpdatedAt: z.number().nonnegative().default(0),
  desktopRenderUpdatedAt: z.number().nonnegative().default(0),
  mobile: SplashViewportProjectSchema.default({
    bgColor: '#040D3A',
    grid: { vertical: 3, horizontal: 3 },
    layers: [],
  }),
  desktop: SplashViewportProjectSchema.default({
    bgColor: '#040D3A',
    grid: { vertical: 3, horizontal: 3 },
    layers: [],
  }),
});

export const BrandSplashLayoutUpdateSchema = BrandSplashConfigSchema.pick({
  mobileRenderUpdatedAt: true,
  desktopRenderUpdatedAt: true,
  mobile: true,
  desktop: true,
});

export const AdCampaignFormatSchema = z.enum(['1:1', '16:9', '9:16']);

export const AdCampaignSchema = z.object({
  id: z.string().min(3).max(64),
  title: z.string().trim().min(1).max(100),
  format: AdCampaignFormatSchema.default('1:1'),
  bgColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#06154F'),
  grid: CreativeGridSchema.default({ vertical: 3, horizontal: 3 }),
  layers: z.array(CreativeLayerSchema).max(50).default([]),
  showAdmin: z.boolean().default(true),
  showClient: z.boolean().default(true),
  sortOrder: z.number().int().min(0).default(0),
  renderUpdatedAt: z.number().nonnegative().default(0),
  renderSizeBytes: z.number().nonnegative().default(0),
  createdAt: z.number().nonnegative().default(0),
  updatedAt: z.number().nonnegative().default(0),
});

export const AdCatalogSchema = z.object({
  version: z.literal(1).default(1),
  campaigns: z.array(AdCampaignSchema).max(50).default([]),
});

export type CreativeGrid = z.infer<typeof CreativeGridSchema>;
export type TextAlign = z.infer<typeof TextAlignSchema>;
export type CreativeImageLayer = z.infer<typeof CreativeImageLayerSchema>;
export type CreativeTextLayer = z.infer<typeof CreativeTextLayerSchema>;
export type CreativeLayer = z.infer<typeof CreativeLayerSchema>;
export type SplashViewportProject = z.infer<typeof SplashViewportProjectSchema>;
export type BrandSplashConfig = z.infer<typeof BrandSplashConfigSchema>;
export type BrandSplashLayoutUpdate = z.infer<typeof BrandSplashLayoutUpdateSchema>;
export type AdCampaignFormat = z.infer<typeof AdCampaignFormatSchema>;
export type AdCampaign = z.infer<typeof AdCampaignSchema>;
export type AdCatalog = z.infer<typeof AdCatalogSchema>;

export const DEFAULT_BRAND_SPLASH_CONFIG: BrandSplashConfig = BrandSplashConfigSchema.parse({});
export const DEFAULT_AD_CATALOG: AdCatalog = AdCatalogSchema.parse({});
