import { X } from 'lucide-react';
import type { InputHTMLAttributes, ReactNode } from 'react';

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  startAdornment?: ReactNode;
  endAdornment?: ReactNode;
  onClear?: () => void;
  containerClassName?: string;
}

/** Input base unificado (36px de altura) con DOM estable para no perder foco ni teclado móvil al limpiar. */
export function Input({
  startAdornment,
  endAdornment,
  onClear,
  containerClassName = '',
  className = '',
  ...rest
}: InputProps) {
  const hasValue = String(rest.value ?? '').length > 0;
  const showClear = Boolean(onClear && hasValue && !rest.disabled && !rest.readOnly);
  const rightCount = (showClear ? 1 : 0) + (endAdornment ? 1 : 0);
  const paddingRight = rightCount >= 2 ? 'pr-14' : rightCount === 1 ? 'pr-8' : '';
  const baseClass =
    'min-h-[36px] h-[36px] w-full rounded border border-subtle bg-input px-2 py-1 text-base font-bold tabular-nums text-primary placeholder:text-muted/50 focus:border-blue-500 focus:outline-none disabled:opacity-50 sm:text-lg';

  return (
    <div className={`relative flex w-full items-center ${containerClassName}`}>
      {startAdornment && (
        <div className="pointer-events-none absolute left-2.5 flex items-center">{startAdornment}</div>
      )}
      <input
        {...rest}
        className={`${baseClass} ${startAdornment ? 'pl-8' : ''} ${paddingRight} ${className}`}
      />
      {(showClear || endAdornment) && (
        <div className="absolute right-1 flex items-center gap-0.5">
          {showClear && (
            <button
              type="button"
              tabIndex={-1}
              onMouseDown={(e) => e.preventDefault()}
              onClick={onClear}
              aria-label="Limpiar"
              title="Limpiar"
              className="inline-flex min-h-[26px] min-w-[26px] cursor-pointer items-center justify-center rounded text-muted transition hover:bg-card-elevated hover:text-primary"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          {endAdornment}
        </div>
      )}
    </div>
  );
}
