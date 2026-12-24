export type NinePointDirection =
  | 'tl'
  | 'tc'
  | 'tr'
  | 'ml'
  | 'mc'
  | 'mr'
  | 'bl'
  | 'bc'
  | 'br';

export type SnapAnchor = 'auto' | NinePointDirection;

interface SnapAnchorSelectorProps {
  value: SnapAnchor;
  onChange: (next: SnapAnchor) => void;
}

const POINTS: Array<{ id: NinePointDirection; label: string }> = [
  { id: 'tl', label: 'Esquina superior izquierda' },
  { id: 'tc', label: 'Borde superior centro' },
  { id: 'tr', label: 'Esquina superior derecha' },
  { id: 'ml', label: 'Borde izquierdo centro' },
  { id: 'mc', label: 'Centro exacto' },
  { id: 'mr', label: 'Borde derecho centro' },
  { id: 'bl', label: 'Esquina inferior izquierda' },
  { id: 'bc', label: 'Borde inferior centro' },
  { id: 'br', label: 'Esquina inferior derecha' },
];

interface NinePointDirectionGridProps {
  value: string | null | undefined;
  onChange: (next: NinePointDirection) => void;
  ariaLabel?: string;
}

/** Control compacto de 9 puntos direccionales (compartido entre Anclaje Imán y Dirección de Sombra). */
export function NinePointDirectionGrid({
  value,
  onChange,
  ariaLabel = 'Selector de 9 puntos de dirección',
}: NinePointDirectionGridProps) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className="grid shrink-0 grid-cols-3 gap-0.5 rounded border border-subtle bg-card p-1"
    >
      {POINTS.map((pt) => {
        const active = value === pt.id;
        return (
          <button
            key={pt.id}
            type="button"
            title={pt.label}
            aria-label={pt.label}
            onClick={() => onChange(pt.id)}
            className={`flex h-4 w-4 cursor-pointer items-center justify-center rounded-[2px] border border-subtle/60 transition ${
              active ? 'border-[#2548E8] bg-[#2548E8]' : 'hover:border-accent/50 hover:bg-accent-soft'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                active ? 'bg-white' : pt.id === 'mc' ? 'bg-accent' : 'bg-slate-400 dark:bg-slate-500'
              }`}
            />
          </button>
        );
      })}
    </div>
  );
}

/** Selector híbrido de punto de guía magnético: "Auto" (Canva/Figma) o 1 de los 9 puntos fijos. */
export function SnapAnchorSelector({ value, onChange }: SnapAnchorSelectorProps) {
  return (
    <div className="flex items-center gap-2 rounded border border-subtle bg-input px-2 py-1.5">
      <div className="min-w-0 flex-1 leading-tight">
        <div className="text-[10px] font-bold text-primary">Anclaje Imán</div>
        <button
          type="button"
          onClick={() => onChange('auto')}
          className={`mt-1 w-full min-h-[32px] cursor-pointer rounded border px-2.5 py-1 text-[11px] font-extrabold transition ${
            value === 'auto'
              ? 'selected-subtle shadow-btn hover:opacity-85'
              : 'border-control bg-button-secondary text-muted hover:text-primary'
          }`}
        >
          Auto (Canva)
        </button>
      </div>

      <NinePointDirectionGrid
        value={value}
        onChange={onChange}
        ariaLabel="Selector de 9 puntos de guía"
      />
    </div>
  );
}
