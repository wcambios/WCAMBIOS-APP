import { formatNumberInputEsCL } from '@wcambios/domain';
import { X } from 'lucide-react';
import {
  useLayoutEffect,
  useRef,
  useState,
  type InputHTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
} from 'react';

function countTokenChars(text: string, liveFormat: boolean): number {
  const re = liveFormat ? /[0-9,]/g : /[0-9.,]/g;
  return (text.match(re) ?? []).length;
}

function findCaretIndexForTokenCount(text: string, targetCount: number, liveFormat: boolean): number {
  if (targetCount <= 0) return 0;
  const re = liveFormat ? /[0-9,]/ : /[0-9.,]/;
  let seen = 0;
  for (let i = 0; i < text.length; i += 1) {
    if (re.test(text[i] ?? '')) {
      seen += 1;
      if (seen >= targetCount) return i + 1;
    }
  }
  return text.length;
}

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
  const inputRef = useRef<HTMLInputElement | null>(null);
  const pendingCaretRef = useRef<number | null>(null);
  const [caretSeq, setCaretSeq] = useState(0);

  useLayoutEffect(() => {
    const targetCount = pendingCaretRef.current;
    const el = inputRef.current;
    if (targetCount === null || !el || document.activeElement !== el) {
      pendingCaretRef.current = null;
      return;
    }
    pendingCaretRef.current = null;
    const nextPos = findCaretIndexForTokenCount(value, targetCount, liveFormat);
    el.setSelectionRange(nextPos, nextPos);
  }, [value, liveFormat, caretSeq]);

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const start = input.selectionStart ?? 0;
    const end = input.selectionEnd ?? 0;
    if (liveFormat && start === end) {
      // Si el cursor está justo después de ".", borra el dígito anterior preservando el cursor
      if (e.key === 'Backspace' && start > 1 && value[start - 1] === '.') {
        e.preventDefault();
        const prefix = value.slice(0, start - 2);
        pendingCaretRef.current = countTokenChars(prefix, true);
        setCaretSeq((s) => s + 1);
        const nextRaw = prefix + value.slice(start);
        onChange(formatNumberInputEsCL(nextRaw, maxDecimals));
        return;
      }
      // Si el cursor está justo antes de ".", Suprimir elimina el dígito siguiente
      if (e.key === 'Delete' && start < value.length - 1 && value[start] === '.') {
        e.preventDefault();
        const prefix = value.slice(0, start);
        pendingCaretRef.current = countTokenChars(prefix, true);
        setCaretSeq((s) => s + 1);
        const nextRaw = prefix + value.slice(start + 2);
        onChange(formatNumberInputEsCL(nextRaw, maxDecimals));
        return;
      }
    }
    onKeyDown?.(e);
  };

  return (
    <div className="space-y-1.5">
      {label && <label className="block text-xs font-semibold text-primary">{label}</label>}
      <div className="relative flex items-center rounded-md border border-subtle bg-input focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-500/20">
        {leftAction && <div className="pl-1.5">{leftAction}</div>}
        <input
          {...rest}
          ref={inputRef}
          type="text"
          inputMode="decimal"
          value={value}
          onKeyDown={handleKeyDown}
          onChange={(e) => {
            const rawVal = e.target.value;
            const rawCaret = e.target.selectionStart ?? rawVal.length;
            pendingCaretRef.current = countTokenChars(rawVal.slice(0, rawCaret), liveFormat);
            setCaretSeq((s) => s + 1);
            if (liveFormat) {
              onChange(formatNumberInputEsCL(rawVal, maxDecimals));
            } else {
              const raw = rawVal.replace(/[^0-9.,]/g, '');
              onChange(raw);
            }
          }}
          className={`min-h-[36px] h-[36px] w-full bg-transparent text-right text-xl leading-none font-extrabold tabular-nums text-primary placeholder:text-sm placeholder:font-semibold placeholder:text-muted/50 focus:outline-none sm:text-2xl ${
            currencyCode ? 'pl-2.5 pr-1.5 sm:pl-3' : 'px-2.5 sm:px-3'
          } ${className}`}
        />
        {currencyCode && (
          <span
            className={`shrink-0 text-sm font-extrabold tracking-wide text-accent select-none ${
              value && onClear ? 'pr-1' : 'pr-2.5'
            }`}
          >
            {currencyCode}
          </span>
        )}
        {value && onClear && (
          <button
            type="button"
            tabIndex={-1}
            onMouseDown={(e) => e.preventDefault()}
            onClick={onClear}
            aria-label="Limpiar monto"
            className="mr-1 inline-flex min-h-[30px] min-w-[30px] items-center justify-center rounded text-muted hover:bg-card-elevated hover:text-primary"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
      {helperText && <p className="text-[11px] text-muted">{helperText}</p>}
    </div>
  );
}
