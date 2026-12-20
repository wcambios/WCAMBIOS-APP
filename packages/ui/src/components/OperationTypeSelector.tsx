export interface OperationTypeOption<T extends string = string> {
  mode: T;
  label: string;
}

interface OperationTypeSelectorProps<T extends string = string> {
  label?: string;
  value: T;
  options: OperationTypeOption<T>[];
  onChange: (value: T) => void;
}

/** Selector unificado de tipo de operación con botones segmentados en móvil y PC. */
export function OperationTypeSelector<T extends string = string>({
  label = 'TIPO DE OPERACIÓN',
  value,
  options,
  onChange,
}: OperationTypeSelectorProps<T>) {
  const gridColsClass = options.length === 2 ? 'grid-cols-2' : 'grid-cols-3';

  return (
    <div className="space-y-1.5">
      <label className="block text-xs font-semibold uppercase tracking-normal text-muted">{label}</label>
      <div className={`grid ${gridColsClass} gap-1 rounded-md bg-input p-1 sm:gap-1.5`}>
        {options.map((op) => {
          const active = op.mode === value;
          return (
            <button
              key={op.mode}
              type="button"
              onClick={() => {
                (document.activeElement as HTMLElement | null)?.blur?.();
                onChange(op.mode);
              }}
              className={`min-h-[38px] cursor-pointer rounded border px-1.5 py-1 text-[11px] leading-tight font-bold transition sm:min-h-[42px] sm:px-2.5 sm:py-1.5 sm:text-xs ${
                active ? 'selected-subtle shadow-2xs' : 'border-transparent text-muted hover:text-primary'
              }`}
            >
              {op.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
