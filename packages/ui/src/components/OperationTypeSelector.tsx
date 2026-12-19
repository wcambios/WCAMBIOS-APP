import { SearchableSelect } from './SearchableSelect.tsx';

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

/** Selector unificado de tipo de operación: SearchableSelect compacto en móvil y botones segmentados en PC. */
export function OperationTypeSelector<T extends string = string>({
  label = 'TIPO DE OPERACIÓN',
  value,
  options,
  onChange,
}: OperationTypeSelectorProps<T>) {
  return (
    <>
      <div className="sm:hidden">
        <SearchableSelect
          label={label}
          value={value}
          onChange={(val) => onChange(val as T)}
          options={options.map((op) => ({
            value: op.mode,
            label: op.label,
          }))}
        />
      </div>

      <div className="hidden space-y-1.5 sm:block">
        <label className="block text-xs font-semibold uppercase tracking-normal text-muted">{label}</label>
        <div className="grid grid-cols-1 gap-1.5 rounded-md bg-input p-1 sm:grid-cols-3">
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
                className={`min-h-[42px] cursor-pointer rounded border px-2.5 py-1.5 text-xs font-bold transition ${
                  active ? 'selected-subtle shadow-2xs' : 'border-transparent text-muted hover:text-primary'
                }`}
              >
                {op.label}
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
}
