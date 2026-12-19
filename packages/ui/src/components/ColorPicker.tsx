import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const PALETTE_COLORS = [
  '#FFFFFF', '#FEF08A', '#93C5FD', '#FCA5A5', '#86EFAC', '#FDBA74', '#D8B4FE', '#2548E8',
  '#E2E8F0', '#FACC15', '#3B82F6', '#EF4444', '#22C55E', '#F97316', '#A855F7', '#1E3A8A',
  '#94A3B8', '#EAB308', '#2563EB', '#DC2626', '#16A34A', '#EA580C', '#9333EA', '#06154F',
  '#475569', '#FDE047', '#60A5FA', '#F87171', '#4ADE80', '#FB923C', '#C084FC', '#040D3A',
  '#1E293B', '#A16207', '#1E40AF', '#7F1D1D', '#14532D', '#7C2D12', '#581C87', '#000000',
] as const;

export interface ColorPickerProps {
  label?: string;
  inlineLabel?: string;
  variant?: 'input' | 'button' | 'swatch';
  value: string | null | undefined;
  onChange: (hex: string) => void;
  onEmpty?: () => void;
  emptyTitle?: string;
  showText?: boolean;
  position?: 'top' | 'bottom';
  compact?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
}

/**
 * Selector de color unificado (PC y móvil) con paleta 8×5 en portal,
 * botón "Vacío" y selector manual `<input type="color">` adaptado a Claro/Oscuro.
 */
export function ColorPicker({
  label,
  inlineLabel,
  variant = 'input',
  value,
  onChange,
  onEmpty,
  emptyTitle = 'Quitar color (Vacío / Predeterminado)',
  showText = true,
  position = 'bottom',
  compact = false,
  disabled = false,
  ariaLabel,
  className = '',
}: ColorPickerProps) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);

  const normalizedVal = (value || '').trim();
  const isEmpty = !normalizedVal;

  const updatePosition = () => {
    const btn = triggerRef.current;
    if (!btn || typeof window === 'undefined') return;
    const rect = btn.getBoundingClientRect();
    const popW = 264;
    const popH = 232;
    const margin = 10;

    let left = rect.left;
    if (left + popW > window.innerWidth - margin) {
      left = Math.max(margin, window.innerWidth - popW - margin);
    }

    let top = position === 'top' ? rect.top - popH - 6 : rect.bottom + 6;
    if (position === 'bottom' && top + popH > window.innerHeight - margin) {
      const flippedTop = rect.top - popH - 6;
      if (flippedTop >= margin) top = flippedTop;
      else top = Math.max(margin, window.innerHeight - popH - margin);
    } else if (position === 'top' && top < margin) {
      const flippedBottom = rect.bottom + 6;
      if (flippedBottom + popH <= window.innerHeight - margin) top = flippedBottom;
      else top = margin;
    }

    setCoords({ top, left });
  };

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, position]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target) || popoverRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onScrollOrResize = () => updatePosition();

    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', onScrollOrResize);
    window.addEventListener('scroll', onScrollOrResize, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onScrollOrResize);
      window.removeEventListener('scroll', onScrollOrResize, true);
    };
  }, [open]);

  const handleEmptyClick = () => {
    if (onEmpty) onEmpty();
    else onChange('');
    setOpen(false);
  };

  const manualColor = /^#[0-9a-fA-F]{6}$/.test(normalizedVal) ? normalizedVal : '#FFFFFF';
  const swatchStyle = !isEmpty
    ? { backgroundColor: normalizedVal }
    : {
        backgroundImage:
          'repeating-conic-gradient(rgba(156,163,175,0.28) 0% 25%, transparent 0% 50%)',
        backgroundSize: '8px 8px',
      };

  const triggerClass =
    variant === 'button'
      ? 'group flex min-h-[32px] cursor-pointer items-center gap-1.5 rounded border border-control bg-button-secondary px-2 text-[10px] font-bold text-muted transition hover:text-primary disabled:cursor-not-allowed disabled:opacity-50'
      : variant === 'swatch'
        ? `group flex ${compact ? 'min-h-[30px]' : 'min-h-[36px]'} shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded border border-control bg-input px-1.5 transition hover:border-accent/60 disabled:cursor-not-allowed disabled:opacity-50`
        : `group flex ${compact ? 'min-h-[30px]' : 'min-h-[36px]'} w-full cursor-pointer items-center gap-1.5 rounded border border-control bg-input px-2 text-left transition hover:border-accent/60 disabled:cursor-not-allowed disabled:opacity-50`;

  const swatchSizeClass =
    variant === 'button'
      ? 'h-4 w-4'
      : variant === 'swatch'
        ? 'h-5 w-5'
        : 'h-5 w-6';

  return (
    <div className={variant === 'input' ? `block ${className}` : `inline-block ${className}`}>
      {label ? (
        <div className="mb-1 text-[10px] font-bold tracking-wider text-muted uppercase">{label}</div>
      ) : null}

      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        aria-label={ariaLabel || label || inlineLabel || 'Seleccionar color'}
        title={isEmpty ? 'Sin color asignado (Vacío)' : `Color: ${normalizedVal.toUpperCase()}`}
        className={triggerClass}
      >
        <span
          style={swatchStyle}
          className={`flex shrink-0 items-center justify-center overflow-hidden rounded-xs border border-subtle ${swatchSizeClass}`}
        >
          {isEmpty ? (
            <svg
              className="h-3.5 w-3.5 text-rose-400/90 transition-colors group-hover:text-rose-500"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2.5}
            >
              <circle cx="12" cy="12" r="8" />
              <line x1="6.5" y1="6.5" x2="17.5" y2="17.5" />
            </svg>
          ) : null}
        </span>

        {variant === 'button' && inlineLabel ? <span>{inlineLabel}</span> : null}

        {variant !== 'button' && showText ? (
          <span className="text-[10px] font-bold text-primary uppercase tabular-nums">
            {normalizedVal ? normalizedVal.toUpperCase() : 'Vacío'}
          </span>
        ) : null}
      </button>

      {open && coords && typeof document !== 'undefined'
        ? createPortal(
            <div
              ref={popoverRef}
              style={{ top: coords.top, left: coords.left }}
              className="fixed z-[120] w-[264px] rounded-xl border border-subtle bg-card p-3 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="grid grid-cols-8 gap-1.5">
                {PALETTE_COLORS.map((c) => {
                  const selected = normalizedVal.toUpperCase() === c.toUpperCase();
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() => {
                        onChange(c);
                        setOpen(false);
                      }}
                      title={c}
                      aria-label={`Color ${c}`}
                      style={{ backgroundColor: c }}
                      className={`h-6 w-6 cursor-pointer rounded-md border shadow-xs transition hover:scale-110 ${
                        selected
                          ? 'border-accent ring-2 ring-accent/70'
                          : 'border-black/15 dark:border-white/15'
                      }`}
                    />
                  );
                })}
              </div>

              <div className="mt-2.5 grid grid-cols-2 items-center gap-2 border-t border-subtle pt-2">
                <button
                  type="button"
                  onClick={handleEmptyClick}
                  title={emptyTitle}
                  className="group flex h-7 cursor-pointer items-center justify-center gap-1.5 rounded-md border border-dashed border-subtle text-muted transition hover:border-rose-400 hover:bg-rose-500/10 hover:text-rose-500"
                >
                  <svg
                    className="h-3.5 w-3.5 shrink-0 text-muted transition-colors group-hover:text-rose-500"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2.5}
                  >
                    <circle cx="12" cy="12" r="9" />
                    <line x1="5.5" y1="5.5" x2="18.5" y2="18.5" />
                  </svg>
                  <span className="text-[10px] font-extrabold tracking-wide">Vacío</span>
                </button>

                <label className="flex h-7 cursor-pointer items-center gap-1.5 rounded-md border border-control bg-input px-2">
                  <span className="shrink-0 text-[10px] font-bold text-muted">Manual:</span>
                  <input
                    type="color"
                    aria-label={`Selector manual ${label || 'color'}`}
                    value={manualColor}
                    onChange={(e) => onChange(e.target.value.toUpperCase())}
                    className="h-5 w-full cursor-pointer border-0 bg-transparent p-0"
                  />
                </label>
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
