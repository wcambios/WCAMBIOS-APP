import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = path.resolve(import.meta.dirname, '..');
const SOURCE_LOGO = path.join(ROOT, 'apps', 'cliente', 'public', 'logo.webp');

const TARGET_DIRS = [
  path.join(ROOT, 'apps', 'cliente', 'public'),
  path.join(ROOT, 'apps', 'admin', 'public'),
];

const SIZES = [
  { name: 'icon-192.png', size: 192, paddingRatio: 0.12 },
  { name: 'icon-512.png', size: 512, paddingRatio: 0.12 },
  { name: 'apple-touch-icon.png', size: 180, paddingRatio: 0.12 },
];

async function generateIcons() {
  const logoBuffer = await fs.readFile(SOURCE_LOGO);

  for (const dir of TARGET_DIRS) {
    await fs.mkdir(dir, { recursive: true });
    for (const item of SIZES) {
      const inner = Math.round(item.size * (1 - item.paddingRatio * 2));
      const resizedLogo = await sharp(logoBuffer)
        .resize(inner, inner, { fit: 'contain', background: { r: 11, g: 15, b: 23, alpha: 0 } })
        .png()
        .toBuffer();

      await sharp({
        create: {
          width: item.size,
          height: item.size,
          channels: 4,
          background: { r: 11, g: 15, b: 23, alpha: 1 },
        },
      })
        .composite([{ input: resizedLogo, gravity: 'center' }])
        .png()
        .toFile(path.join(dir, item.name));

      console.log(`Generated ${path.relative(ROOT, path.join(dir, item.name))}`);
    }
  }
}

generateIcons().catch((err) => {
  console.error(err);
  process.exit(1);
});
