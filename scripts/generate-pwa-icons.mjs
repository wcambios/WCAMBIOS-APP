import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = path.resolve(import.meta.dirname, '..');
const SOURCE_LOGO = path.join(ROOT, 'apps', 'cliente', 'public', 'logo.png');
const SOURCE_SPLASH_GRAPHIC =
  'C:/Users/Shark/.gemini/antigravity/brain/3e17118b-7896-447f-833b-91ba550310f8/.user_uploaded/media_1797747044832_2e2f229f.png';

const SOLID_BG = { r: 4, g: 13, b: 58, alpha: 1 }; // #040d3a
const TRANSPARENT_BG = { r: 0, g: 0, b: 0, alpha: 0 };

const TARGET_DIRS = [
  path.join(ROOT, 'apps', 'cliente', 'public'),
  path.join(ROOT, 'apps', 'admin', 'public'),
];

async function createIcon(logoBuffer, size, { transparent, paddingRatio }) {
  const inner = Math.round(size * (1 - paddingRatio * 2));
  const resizedLogo = await sharp(logoBuffer)
    .resize(inner, inner, { fit: 'contain', background: TRANSPARENT_BG })
    .png()
    .toBuffer();

  return sharp({
    create: {
      width: size,
      height: size,
      channels: 4,
      background: transparent ? TRANSPARENT_BG : SOLID_BG,
    },
  })
    .composite([{ input: resizedLogo, gravity: 'center' }])
    .png({ compressionLevel: 9 })
    .toBuffer();
}

async function createSplash1080x1920(splashGraphicBuffer) {
  const width = 1080;
  const height = 1920;
  const trimmedGraphic = await sharp(splashGraphicBuffer).trim().png().toBuffer();
  // Ancho interno 64% (20% menor que 80%) para proporción equilibrada en móviles y PC sin recortar bordes
  const targetBox = Math.round(width * 0.64);
  const resizedGraphic = await sharp(trimmedGraphic)
    .resize(targetBox, targetBox, { fit: 'contain', background: TRANSPARENT_BG })
    .png()
    .toBuffer();

  return sharp({
    create: {
      width,
      height,
      channels: 4,
      background: SOLID_BG,
    },
  })
    .composite([{ input: resizedGraphic, gravity: 'center' }])
    .png({ compressionLevel: 9 })
    .toBuffer();
}

async function generateIcons() {
  const rawLogoBuffer = await fs.readFile(SOURCE_LOGO);
  const trimmedLogoBuffer = await sharp(rawLogoBuffer).trim().png().toBuffer();

  // Ambos proyectos (Cliente y Admin) comparten exactamente el mismo juego de íconos limpios
  const iconSpecs = [
    { name: 'icon-192.png', size: 192, transparent: false, paddingRatio: 0.17 },
    { name: 'icon-512.png', size: 512, transparent: false, paddingRatio: 0.17 },
    { name: 'apple-touch-icon.png', size: 180, transparent: false, paddingRatio: 0.15 },
    { name: 'icon-any-192.png', size: 192, transparent: true, paddingRatio: 0.12 },
    { name: 'icon-any-512.png', size: 512, transparent: true, paddingRatio: 0.12 },
  ];

  const generatedIcons = new Map();
  for (const spec of iconSpecs) {
    generatedIcons.set(
      spec.name,
      await createIcon(trimmedLogoBuffer, spec.size, {
        transparent: spec.transparent,
        paddingRatio: spec.paddingRatio,
      }),
    );
  }

  let splashBuffer = null;
  try {
    const rawSplash = await fs.readFile(SOURCE_SPLASH_GRAPHIC);
    splashBuffer = await createSplash1080x1920(rawSplash);
  } catch {
    console.warn('Splash source graphic not found; keeping existing splash.png');
  }

  for (const dir of TARGET_DIRS) {
    await fs.mkdir(dir, { recursive: true });
    for (const [name, buf] of generatedIcons.entries()) {
      const targetPath = path.join(dir, name);
      await fs.writeFile(targetPath, buf);
      console.log(`Generated ${path.relative(ROOT, targetPath)} (${buf.length} bytes)`);
    }
    if (splashBuffer) {
      const splashPath = path.join(dir, 'splash.png');
      await fs.writeFile(splashPath, splashBuffer);
      console.log(`Generated ${path.relative(ROOT, splashPath)} (${splashBuffer.length} bytes)`);
    }
  }
}

generateIcons().catch((err) => {
  console.error(err);
  process.exit(1);
});
