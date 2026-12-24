import { formatNumberInputEsCL, formatValueForEsCLInput, parseEsCLNumber } from '@wcambios/domain';
import { ChevronDown, ChevronUp, X } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';

interface CommonNumericInputProps {
  min?: number;
  max?: number;
  step?: number;
  decimals?: number;
  minDecimals?: number;
  /** Cuando > 0, usa paso fino (10^-N) si el valor/borrador actual tiene exactamente N decimales (ej. 3 para 1.041). */
  fineStepDecimals?: number;
  suffix?: string;
  allowNegative?: boolean;
  disabled?: boolean;
  compact?: boolean;
  hideMobileControls?: boolean;
  className?: string;
  inputClassName?: string;
  placeholder?: string;
  ariaLabel?: string;
  id?: string;
  maxLength?: number;
}

export type NumericInputProps = CommonNumericInputProps &
  (
    | {
        mode?: 'number';
        value: number;
        onChange: (next: number) => void;
      }
    | {
        mode: 'es-CL';
        value: string;
        onChange: (next: string) => void;
        maxDecimals?: number;
        maxDigits?: number;
      }
  );

function roundToDecimals(num: number, decimals: number): number {
  if (!Number.isFinite(num)) return 0;
  if (decimals <= 0) return Math.round(num);
  const factor = 10 ** decimals;
  return Math.round(num * factor) / factor;
}

function formatPlainDraft(val: number, decimals: number, minDecimals = 0): string {
  if (!Number.isFinite(val)) return '';
  const rounded = roundToDecimals(val, decimals);
  const raw = String(rounded);
  if (minDecimals <= 0 || decimals <= 0) return raw;
  const [, dec = ''] = raw.split('.');
  const targetDecs = Math.max(Math.min(minDecimals, decimals), dec.length);
  return rounded.toFixed(targetDecs);
}

function countDraftDecimals(raw: string): number {
  const normalized = raw.replace(/,/g, '.');
  const dotIdx = normalized.indexOf('.');
  if (dotIdx < 0) return 0;
  return normalized.slice(dotIdx + 1).replace(/\D/g, '').length;
}

function sanitizePlainDraft(raw: string, allowNegative: boolean, allowDecimal: boolean): string {
  const normalized = raw.replace(/,/g, '.');
  let out = '';
  let hasDot = false;
  for (let i = 0; i < normalized.length; i += 1) {
    const ch = normalized[i];
    if (ch >= '0' && ch <= '9') {
      out += ch;
    } else if (ch === '-' && allowNegative && i === 0 && !out.includes('-')) {
      out += '-';
    } else if (ch === '.' && allowDecimal && !hasDot) {
      hasDot = true;
      out += '.';
    }
  }
  return out;
}

function limitDigitsEsCL(formatted: string, maxDigits?: number): string {
  if (!maxDigits) return formatted;
  const digitsOnly = formatted.replace(/[^\d]/g, '');
  if (digitsOnly.length <= maxDigits) return formatted;
  let kept = '';
  let count = 0;
  for (const ch of formatted) {
    if (/\d/.test(ch)) {
      if (count >= maxDigits) break;
      count += 1;
      kept += ch;
    } else {
      kept += ch;
    }
  }
  return kept;
}

function isIntermediatePlain(s: string): boolean {
  return s === '' || s === '-' || s === '.' || s === '-.' || s.endsWith('.');
}

/**
 * Componente numérico único reutilizable en toda la aplicación (Claro/Oscuro):
 * - Incluye siempre botón `X` de limpieza y flechas `▲/▼` con DOM estable (no esconde el teclado móvil).
 * - Mantiene sufijos `%` / `°` centrados pegados al número (`50 %`, `90°`).
 * - Soporta `mode="number"` (números JS) y `mode="es-CL"` (formato latino con coma decimal).
 */
export function NumericInput(props: NumericInputProps) {
  const {
    mode = 'number',
    min,
    max,
    step = 1,
    decimals = 0,
    minDecimals = 0,
    fineStepDecimals = 0,
    suffix,
    allowNegative = min !== undefined ? min < 0 : false,
    disabled = false,
    compact = false,
    hideMobileControls = false,
    className = '',
    inputClassName = '',
    placeholder,
    ariaLabel,
    id,
    maxLength,
  } = props;

  const isEsCL = mode === 'es-CL';
  const esMaxDecimals = isEsCL ? (props as Extract<NumericInputProps, { mode: 'es-CL' }>).maxDecimals ?? 4 : decimals;
  const esMaxDigits = isEsCL ? (props as Extract<NumericInputProps, { mode: 'es-CL' }>).maxDigits : undefined;

  const inputRef = useRef<HTMLInputElement | null>(null);
  const preserveFineRef = useRef(false);
  const lastEmittedRef = useRef<number | null>(null);
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState(() =>
    isEsCL ? String(props.value ?? '') : formatPlainDraft(props.value as number, decimals, minDecimals),
  );

  useEffect(() => {
    if (focused) return;
    if (isEsCL) {
      setDraft(String(props.value ?? ''));
    } else {
      const numericVal = props.value as number;
      if (lastEmittedRef.current === null || Math.abs(lastEmittedRef.current - numericVal) > 1e-9) {
        preserveFineRef.current = fineStepDecimals > 0 && countDraftDecimals(String(roundToDecimals(numericVal, decimals))) >= fineStepDecimals;
      }
      lastEmittedRef.current = null;
      const effectiveMin =
        fineStepDecimals > 0 && preserveFineRef.current ? Math.max(minDecimals, fineStepDecimals) : minDecimals;
      setDraft(formatPlainDraft(numericVal, decimals, effectiveMin));
    }
  }, [props.value, isEsCL, decimals, minDecimals, fineStepDecimals, focused]);

  const clampAndRound = (num: number, decs: number): number => {
    let next = roundToDecimals(num, decs);
    if (min !== undefined) next = Math.max(min, next);
    if (max !== undefined) next = Math.min(max, next);
    return roundToDecimals(next, decs);
  };

  const handleTextChange = (raw: string) => {
    if (isEsCL) {
      const esChange = (props as Extract<NumericInputProps, { mode: 'es-CL' }>).onChange;
      if (raw === '') {
        setDraft('');
        esChange('');
        return;
      }
      const formatted = limitDigitsEsCL(formatNumberInputEsCL(raw, esMaxDecimals), esMaxDigits);
      const bounded = maxLength ? formatted.slice(0, maxLength) : formatted;
      setDraft(bounded);
      esChange(bounded);
      return;
    }

    const numChange = (props as Extract<NumericInputProps, { mode?: 'number' }>).onChange;
    const cleaned = sanitizePlainDraft(raw, allowNegative, decimals > 0);
    const bounded = maxLength ? cleaned.slice(0, maxLength) : cleaned;
    setDraft(bounded);
    if (fineStepDecimals > 0) {
      preserveFineRef.current = countDraftDecimals(bounded) >= fineStepDecimals;
    }
    if (isIntermediatePlain(bounded)) return;

    const parsed = Number(bounded);
    if (!Number.isFinite(parsed)) return;
    const inRange = (min === undefined || parsed >= min) && (max === undefined || parsed <= max);
    if (inRange) {
      const rounded = roundToDecimals(parsed, decimals);
      lastEmittedRef.current = rounded;
      numChange(rounded);
    }
  };

  const commitDraft = () => {
    if (isEsCL) {
      const esChange = (props as Extract<NumericInputProps, { mode: 'es-CL' }>).onChange;
      if (!draft.trim()) {
        setDraft('');
        esChange('');
        return;
      }
      const parsed = parseEsCLNumber(draft);
      if (parsed === null) {
        setDraft(String(props.value ?? ''));
        return;
      }
      const clamped = clampAndRound(parsed, esMaxDecimals);
      if (clamped !== parsed) {
        const formatted = limitDigitsEsCL(formatValueForEsCLInput(clamped, esMaxDecimals), esMaxDigits);
        setDraft(formatted);
        esChange(formatted);
      }
      return;
    }

    const numChange = (props as Extract<NumericInputProps, { mode?: 'number' }>).onChange;
    const effectiveMin =
      fineStepDecimals > 0 && preserveFineRef.current ? Math.max(minDecimals, fineStepDecimals) : minDecimals;
    const trimmed = draft.trim();
    if (isIntermediatePlain(trimmed)) {
      const candidate = trimmed.endsWith('.') ? Number(trimmed.slice(0, -1)) : Number.NaN;
      if (Number.isFinite(candidate) && trimmed !== '.') {
        const clamped = clampAndRound(candidate, decimals);
        lastEmittedRef.current = clamped;
        numChange(clamped);
        setDraft(formatPlainDraft(clamped, decimals, effectiveMin));
        return;
      }
      preserveFineRef.current = false;
      setDraft(formatPlainDraft(props.value as number, decimals, minDecimals));
      return;
    }

    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) {
      preserveFineRef.current = false;
      setDraft(formatPlainDraft(props.value as number, decimals, minDecimals));
      return;
    }
    const clamped = clampAndRound(parsed, decimals);
    if (fineStepDecimals > 0) {
      preserveFineRef.current = countDraftDecimals(trimmed) >= fineStepDecimals;
    }
    const nextMin =
      fineStepDecimals > 0 && preserveFineRef.current ? Math.max(minDecimals, fineStepDecimals) : minDecimals;
    lastEmittedRef.current = clamped;
    numChange(clamped);
    setDraft(formatPlainDraft(clamped, decimals, nextMin));
  };

  const handleClear = () => {
    if (disabled) return;
    setFocused(true);
    setDraft('');
    if (isEsCL) {
      (props as Extract<NumericInputProps, { mode: 'es-CL' }>).onChange('');
    }
    inputRef.current?.focus();
  };

  const resolveStepDelta = (sign: 1 | -1): number => {
    if (!isEsCL && fineStepDecimals > 0) {
      const hasFineDraft = preserveFineRef.current || countDraftDecimals(draft) >= fineStepDecimals;
      if (hasFineDraft) {
        preserveFineRef.current = true;
        return sign * 10 ** -fineStepDecimals;
      }
    }
    return sign * step;
  };

  const stepBy = (delta: number) => {
    if (disabled) return;
    if (isEsCL) {
      const esChange = (props as Extract<NumericInputProps, { mode: 'es-CL' }>).onChange;
      const curr = parseEsCLNumber(draft) ?? parseEsCLNumber(String(props.value ?? '')) ?? 0;
      const next = clampAndRound(curr + delta, esMaxDecimals);
      const formatted = limitDigitsEsCL(formatValueForEsCLInput(next, esMaxDecimals), esMaxDigits);
      setDraft(formatted);
      esChange(formatted);
      return;
    }

    const numChange = (props as Extract<NumericInputProps, { mode?: 'number' }>).onChange;
    const parsedDraft = !isIntermediatePlain(draft) ? Number(draft) : Number.NaN;
    const base = focused && Number.isFinite(parsedDraft) ? parsedDraft : (props.value as number);
    const next = clampAndRound(base + delta, decimals);
    const effectiveMin =
      fineStepDecimals > 0 && preserveFineRef.current ? Math.max(minDecimals, fineStepDecimals) : minDecimals;
    lastEmittedRef.current = next;
    setDraft(formatPlainDraft(next, decimals, effectiveMin));
    numChange(next);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      stepBy(resolveStepDelta(1));
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      stepBy(resolveStepDelta(-1));
    } else if (e.key === 'Enter') {
      commitDraft();
    }
  };

  const heightClass = compact ? 'min-h-[30px] h-[30px]' : 'min-h-[36px] h-[36px]';
  const showClear = !disabled && draft.length > 0;

  return (
    <div
      className={`flex w-full items-center overflow-hidden rounded border border-control bg-input text-primary transition focus-within:border-accent ${heightClass} ${
        disabled ? 'opacity-50' : ''
      } ${className}`}
    >
      <div
        onClick={() => !disabled && inputRef.current?.focus()}
        className="flex h-full min-w-0 flex-1 cursor-text items-center justify-center px-1"
      >
        <div className="inline-flex max-w-full items-baseline justify-center">
          <div className="inline-grid max-w-full items-baseline">
            <span
              aria-hidden="true"
              className={`pointer-events-none invisible col-start-1 row-start-1 text-center text-xs font-bold leading-none whitespace-pre tabular-nums ${inputClassName}`}
            >
              {draft || placeholder || '0'}
            </span>
            <input
              ref={inputRef}
              id={id}
              size={1}
              type="text"
              inputMode={isEsCL || decimals > 0 || allowNegative ? 'decimal' : 'numeric'}
              aria-label={ariaLabel}
              placeholder={placeholder}
              disabled={disabled}
              value={draft}
              onFocus={() => setFocused(true)}
              onBlur={() => {
                setFocused(false);
                commitDraft();
              }}
              onChange={(e) => handleTextChange(e.target.value)}
              onKeyDown={handleKeyDown}
              className={`col-start-1 row-start-1 w-0 min-w-full border-0 bg-transparent p-0 text-center text-xs font-bold leading-none text-primary placeholder:text-muted/50 focus:outline-none tabular-nums ${inputClassName}`}
            />
          </div>
          {suffix ? (
            <span className="shrink-0 select-none text-xs font-bold leading-none whitespace-pre text-primary/85">
              {` ${suffix}`}
            </span>
          ) : null}
        </div>
      </div>

      {showClear ? (
        <button
          type="button"
          tabIndex={-1}
          onMouseDown={(e) => e.preventDefault()}
          onClick={handleClear}
          aria-label={`Limpiar ${ariaLabel || 'valor'}`}
          title="Limpiar"
          className={`mr-0.5 h-4 w-4 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted transition hover:bg-card-elevated hover:text-primary sm:h-5 sm:w-5 ${
            hideMobileControls ? 'hidden sm:inline-flex' : 'inline-flex'
          }`}
        >
          <X className="h-3 w-3" />
        </button>
      ) : null}

      <div
        className={`h-full w-[16px] shrink-0 flex-col border-l border-subtle bg-card/70 sm:w-[18px] ${
          hideMobileControls ? 'hidden sm:flex' : 'flex'
        }`}
      >
        <button
          type="button"
          tabIndex={-1}
          disabled={disabled}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => stepBy(resolveStepDelta(1))}
          aria-label={`Incrementar ${ariaLabel || 'valor'}`}
          className="flex flex-1 cursor-pointer items-center justify-center border-b border-subtle/60 text-muted transition hover:bg-accent-soft hover:text-accent disabled:cursor-not-allowed"
        >
          <ChevronUp className="h-2.5 w-2.5" />
        </button>
        <button
          type="button"
          tabIndex={-1}
          disabled={disabled}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => stepBy(resolveStepDelta(-1))}
          aria-label={`Disminuir ${ariaLabel || 'valor'}`}
          className="flex flex-1 cursor-pointer items-center justify-center text-muted transition hover:bg-accent-soft hover:text-accent disabled:cursor-not-allowed"
        >
          <ChevronDown className="h-2.5 w-2.5" />
        </button>
      </div>
    </div>
  );
}
