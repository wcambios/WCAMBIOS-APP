import { formatNumberInputEsCL } from '@wcambios/domain';
import { X } from 'lucide-react';
import type { InputHTMLAttributes, KeyboardEvent, ReactNode } from 'react';

interface CurrencyInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> {
  label?: string;
  value: string;
  onChange: (value: string) => void;
  currencyCode?: string;
  onClear?: () => void;
  liveFormat?: boolean;
  maxDecimals?: number;
  helperText?: string;
  leftAction?: ReactNode;
}

export function CurrencyInput({
  label,
  value,
  onChange,
  currencyCode,
  onClear,
  liveFormat = false,
  maxDecimals = 2,
  helperText,
  leftAction,
  className = '',
  onKeyDown,
  ...rest
}: CurrencyInputProps) {
  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (liveFormat && e.key === 'Backspace') {
      const input = e.currentTarget;
      const start = input.selectionStart ?? 0;
      const end = input.selectionEnd ?? 0;
      // Si el cursor está justo después de un separador de miles ".", borrar el dígito anterior
      if (start === end && start > 1 && value[start - 1] === '.') {
        e.preventDefault();
        const nextRaw = value.slice(0, start - 2) + value.slice(start);
        onChange(formatNumberInputEsCL(nextRaw, maxDecimals));
        return;
      }
    }
    onKeyDown?.(e);
  };

  return (
    <div className="space-y-1.5">
      {label && <label className="block text-xs font-semibold text-primary">{label}</label>}
      <div className="relative flex items-center rounded-xl border border-subtle bg-input focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-500/20">
        {leftAction && <div className="pl-1.5">{leftAction}</div>}
        <input
          {...rest}
          type="text"
          inputMode="decimal"
          value={value}
          onKeyDown={handleKeyDown}
          onChange={(e) => {
            if (liveFormat) {
              onChange(formatNumberInputEsCL(e.target.value, maxDecimals));
            } else {
              const raw = e.target.value.replace(/[^0-9.,]/g, '');
              onChange(raw);
            }
          }}
          className={`min-h-[38px] h-[38px] w-full bg-transparent px-2.5 text-base font-bold tabular-nums text-primary placeholder:text-muted/50 focus:outline-none sm:px-3 sm:text-lg ${className}`}
        />
        {currencyCode && (
          <span className="pr-2 text-xs font-bold tracking-wide text-accent select-none">{currencyCode}</span>
        )}
        {value && onClear && (
          <button
            type="button"
            onClick={onClear}
            aria-label="Limpiar monto"
            className="mr-1 inline-flex min-h-[30px] min-w-[30px] items-center justify-center rounded-lg text-muted hover:bg-card-elevated hover:text-primary"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
      {helperText && <p className="text-[11px] text-muted">{helperText}</p>}
    </div>
  );
}
