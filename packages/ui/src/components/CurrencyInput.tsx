import { X } from 'lucide-react';
import type { InputHTMLAttributes } from 'react';

interface CurrencyInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> {
  label?: string;
  value: string;
  onChange: (value: string) => void;
  currencyCode?: string;
  onClear?: () => void;
}

export function CurrencyInput({
  label,
  value,
  onChange,
  currencyCode,
  onClear,
  className = '',
  ...rest
}: CurrencyInputProps) {
  return (
    <div className="space-y-1.5">
      {label && <label className="block text-xs font-semibold uppercase tracking-wider text-muted">{label}</label>}
      <div className="relative flex items-center rounded-xl border border-subtle bg-input focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-500/20">
        {currencyCode && (
          <span className="pl-3.5 text-xs font-bold tracking-wide text-muted select-none">{currencyCode}</span>
        )}
        <input
          {...rest}
          type="text"
          inputMode="decimal"
          value={value}
          onChange={(e) => {
            const raw = e.target.value.replace(/[^0-9.,]/g, '');
            onChange(raw);
          }}
          className={`min-h-[48px] w-full bg-transparent px-3 text-lg font-bold tabular-nums text-primary placeholder:text-muted/50 focus:outline-none ${className}`}
        />
        {value && onClear && (
          <button
            type="button"
            onClick={onClear}
            aria-label="Limpiar monto"
            className="mr-1.5 inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg text-muted hover:bg-card-elevated hover:text-primary"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );
}
