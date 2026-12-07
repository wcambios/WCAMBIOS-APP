import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const LEGACY_ROOT = path.resolve(ROOT, '..', 'WCAMBIOS');
const PRES_ID = '1iws2oqtjfaFQAo8UldQWARKoqVpHMyFjOeEIUDwoUmE';

const SLIDE_NAMES = [
  'CHILE.png',
  'VENEZUELA.png',
  'COLOMBIA.png',
  'PERU.png',
  'RECARGA_CELULAR_VENEZUELA.png',
  'PUBLICIDAD_A_VENEZUELA.png',
];

async function extractTemplates() {
  const outDir = path.join(ROOT, 'apps', 'admin', 'public', 'flyer-templates');
  fs.mkdirSync(outDir, { recursive: true });

  const raw = execSync(`gslides readonly extract-images ${PRES_ID} --json`, {
    encoding: 'utf8',
    maxBuffer: 10 * 1024 * 1024,
  });
  const items = JSON.parse(raw);
  if (!Array.isArray(items) || items.length < 6) {
    throw new Error(`Se esperaban 6 imágenes en Slides y se recibieron ${items?.length ?? 0}`);
  }

  for (let i = 0; i < 6; i++) {
    const { url } = items[i];
    const targetPath = path.join(outDir, SLIDE_NAMES[i]);
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`Error descargando ${SLIDE_NAMES[i]}: HTTP ${res.status}`);
    }
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length <= 10240) {
      throw new Error(`${SLIDE_NAMES[i]} es demasiado pequeño (${buf.length} bytes)`);
    }
    fs.writeFileSync(targetPath, buf);
    console.log(`✅ ${SLIDE_NAMES[i]} (${(buf.length / 1024).toFixed(1)} KB)`);
  }
}

function extractLogo() {
  const clientHtmlPath = path.join(LEGACY_ROOT, 'CLIENTE', 'F_CALCULADORA_CLIENTE.html');
  const html = fs.readFileSync(clientHtmlPath, 'utf8');
  const match = html.match(/src="data:image\/webp;base64,([A-Za-z0-9+/=]+)"/);
  if (!match) {
    throw new Error('No se encontró el logo base64 en F_CALCULADORA_CLIENTE.html');
  }
  const webpBuf = Buffer.from(match[1], 'base64');
  for (const app of ['admin', 'cliente']) {
    const pubDir = path.join(ROOT, 'apps', app, 'public');
    fs.mkdirSync(pubDir, { recursive: true });
    fs.writeFileSync(path.join(pubDir, 'logo.webp'), webpBuf);
    console.log(`✅ apps/${app}/public/logo.webp (${(webpBuf.length / 1024).toFixed(1)} KB)`);
  }
}

await extractTemplates();
extractLogo();
