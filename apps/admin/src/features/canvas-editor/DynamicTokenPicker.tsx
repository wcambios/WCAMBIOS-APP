import {
  COUNTRIES,
  getDynamicTokenCatalog,
  type CountryCode,
  type DynamicAdsContext,
} from '@wcambios/domain';
import { CountryFlag } from '@wcambios/ui';
import { Sparkles } from 'lucide-react';
import { useMemo, useState } from 'react';

interface DynamicTokenPickerProps {
  context: DynamicAdsContext;
  onInsertToken: (token: string) => void;
}

// Orden estricto solicitado: Chile, Venezuela, Colombia, Perú, Argentina, Ecuador, EEUU, Panamá
const ORDERED_COUNTRIES: CountryCode[] = ['CL', 'VE', 'CO', 'PE', 'AR', 'EC', 'US', 'PA'];

/** Selector por categorías y filtro por país con banderas para insertar tasas, dólares, notas y recargas dinámicas. */
export function DynamicTokenPicker({ context, onInsertToken }: DynamicTokenPickerProps) {
  const categories = useMemo(() => getDynamicTokenCatalog(context), [context]);
  const [activeCat, setActiveCat] = useState(categories[0]?.id || 'rates');
  const [countryFilter, setCountryFilter] = useState<CountryCode | 'ALL'>('ALL');

  const current = categories.find((c) => c.id === activeCat) || categories[0];

  const filteredItems = useMemo(() => {
    if (!current) return [];
    const items =
      countryFilter === 'ALL' || activeCat === 'dates'
        ? current.items
        : current.items.filter((item) => item.countries?.includes(countryFilter));

    return [...items].sort((a, b) => {
      const aRank = ORDERED_COUNTRIES.indexOf(a.countries?.[0] || 'ES');
      const bRank = ORDERED_COUNTRIES.indexOf(b.countries?.[0] || 'ES');
      const ra = aRank >= 0 ? aRank : 99;
      const rb = bRank >= 0 ? bRank : 99;
      return ra - rb;
    });
  }, [current, countryFilter, activeCat]);

  return (
    <div className="space-y-1.5 rounded-md border border-subtle bg-input/70 p-2">
      <div className="flex items-center gap-1.5 text-[11px] font-bold text-accent">
        <Sparkles className="h-3.5 w-3.5 shrink-0" />
        <span>Insertar Dato Dinámico en Tiempo Real</span>
      </div>

      {/* Categorías arriba */}
      <div className="flex flex-wrap gap-1">
        {categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setActiveCat(cat.id)}
            className={`min-h-[28px] cursor-pointer rounded border px-2 text-[10px] font-bold transition ${
              activeCat === cat.id
                ? 'selected-subtle'
                : 'border-control bg-button-secondary text-muted hover:text-primary'
            }`}
          >
            {cat.title}
          </button>
        ))}
      </div>

      {/* Sección separada de Filtros por país en el orden estricto */}
      <div className="space-y-1 border-t border-subtle/70 pt-1.5">
        <div className="text-[10px] font-bold tracking-wider text-muted uppercase">Filtros</div>
        <div className="flex flex-wrap gap-1">
          <button
            type="button"
            onClick={() => setCountryFilter('ALL')}
            className={`min-h-[26px] cursor-pointer rounded border px-2 text-[10px] font-bold transition ${
              countryFilter === 'ALL'
                ? 'selected-subtle'
                : 'border-control bg-button-secondary text-muted hover:text-primary'
            }`}
          >
            Todos
          </button>
          {ORDERED_COUNTRIES.map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => setCountryFilter(code)}
              className={`inline-flex min-h-[26px] cursor-pointer items-center gap-1 rounded border px-1.5 text-[10px] font-bold transition ${
                countryFilter === code
                  ? 'selected-subtle'
                  : 'border-control bg-button-secondary text-muted hover:text-primary'
              }`}
            >
              <CountryFlag code={code} />
              <span>{COUNTRIES[code].name}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="grid max-h-[128px] grid-cols-1 gap-1 overflow-y-auto pr-0.5 sm:grid-cols-2">
        {filteredItems.length === 0 ? (
          <div className="col-span-full py-2 text-center text-[11px] text-muted">
            Sin datos en esta categoría para el país seleccionado.
          </div>
        ) : (
          filteredItems.map((item) => (
            <button
              key={item.token}
              type="button"
              onClick={() => onInsertToken(item.token)}
              className="flex min-h-[32px] cursor-pointer items-center justify-between gap-2 rounded border border-subtle bg-card px-2 py-1 text-left text-[11px] transition hover:border-accent-subtle hover:bg-accent-soft"
            >
              <span className="truncate font-semibold text-primary">{item.label}</span>
              <span className="shrink-0 truncate rounded bg-accent-soft px-1.5 py-0.5 text-[10px] font-extrabold text-accent tabular-nums">
                {item.preview}
              </span>
            </button>
          ))
        )}
      </div>
    </div>
  );
}
