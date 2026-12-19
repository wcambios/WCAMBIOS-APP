import { ADVERTISING_FONTS } from '@wcambios/domain';

const GOOGLE_FONT_PARAMS: Record<string, string> = {
  Poppins: 'Poppins:ital,wght@0,300;0,400;0,500;0,600;0,700;0,800;0,900;1,400;1,700',
  'Bebas Neue': 'Bebas+Neue:wght@400',
  Oswald: 'Oswald:wght@300;400;500;600;700',
  Anton: 'Anton:wght@400',
  'Playfair Display': 'Playfair+Display:ital,wght@0,400;0,500;0,600;0,700;0,800;0,900;1,400;1,700',
  Inter: 'Inter:ital,wght@0,300;0,400;0,500;0,600;0,700;0,800;0,900;1,400;1,700',
  Lato: 'Lato:ital,wght@0,300;0,400;0,700;0,900;1,400;1,700',
  Raleway: 'Raleway:ital,wght@0,300;0,400;0,500;0,600;0,700;0,800;0,900;1,400;1,700',
  Merriweather: 'Merriweather:ital,wght@0,300;0,400;0,700;0,900;1,400;1,700',
  Rubik: 'Rubik:ital,wght@0,300;0,400;0,500;0,600;0,700;0,800;0,900;1,400;1,700',
  Nunito: 'Nunito:ital,wght@0,300;0,400;0,600;0,700;0,800;0,900;1,400;1,700',
  'Barlow Condensed': 'Barlow+Condensed:ital,wght@0,400;0,500;0,600;0,700;0,800;0,900;1,700',
  'DM Sans': 'DM+Sans:ital,wght@0,400;0,500;0,700;1,400;1,700',
  'Work Sans': 'Work+Sans:ital,wght@0,300;0,400;0,500;0,600;0,700;0,800;0,900;1,400;1,700',
  Pacifico: 'Pacifico:wght@400',
  Bangers: 'Bangers:wght@400',
  'Abril Fatface': 'Abril+Fatface:wght@400',
  'Space Grotesk': 'Space+Grotesk:wght@300;400;500;600;700',
};

const injectedFamilies = new Set<string>(['Montserrat', 'Roboto']);

/** Carga bajo demanda fuentes adicionales de Google Fonts (Montserrat y Roboto ya vienen empaquetadas localmente). */
export function loadAdvertisingFontsOnDemand(families?: string[]): void {
  if (typeof document === 'undefined') return;
  const targets = (families && families.length > 0 ? families : ADVERTISING_FONTS.map((f) => f.family)).filter(
    (fam) => fam !== 'Montserrat' && fam !== 'Roboto' && !injectedFamilies.has(fam) && GOOGLE_FONT_PARAMS[fam],
  );
  if (targets.length === 0) return;

  const query = targets.map((fam) => `family=${GOOGLE_FONT_PARAMS[fam]}`).join('&');
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?${query}&display=swap`;
  link.setAttribute('data-wcambios-fonts', targets.join(','));
  document.head.appendChild(link);
  targets.forEach((fam) => injectedFamilies.add(fam));
}

/** Espera a que las fuentes usadas estén listas antes de renderizar un Canvas compuesto. */
export async function ensureAdvertisingFontsReady(
  specs: Array<{ family: string; weight: number; italic: boolean }>,
): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) return;
  loadAdvertisingFontsOnDemand(specs.map((s) => s.family));

  const tasks = specs.map(async (s) => {
    const style = s.italic ? 'italic' : 'normal';
    try {
      await Promise.race([
        document.fonts.load(`${style} ${s.weight} 48px "${s.family}"`),
        new Promise((r) => setTimeout(r, 2500)),
      ]);
    } catch {
      // continuar con fallback si no hay conexión externa
    }
  });
  await Promise.all(tasks);
}
