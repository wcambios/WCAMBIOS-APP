import { Check, ChevronDown, Search, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Modal } from './Modal.tsx';

export interface SelectOption {
  value: string;
  label: string;
  sublabel?: string;
  icon?: ReactNode;
  labelStyle?: CSSProperties;
}

function normalizeSearchText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

interface SearchableSelectProps {
  label?: string;
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  compact?: boolean;
  allowCustomValue?: boolean;
  triggerClassName?: string;
}

export function SearchableSelect({
  label,
  value,
  options,
  onChange,
  placeholder = 'Seleccionar...',
  disabled = false,
  compact = false,
  allowCustomValue = false,
  triggerClassName = '',
}: SearchableSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [mobileAnchor, setMobileAnchor] = useState<{ top: number; maxHeight: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const selected = useMemo(() => options.find((opt) => opt.value === value), [options, value]);
  const filtered = useMemo(() => {
    const q = normalizeSearchText(query.trim());
    if (!q) return options;
    return options.filter(
      (o) => normalizeSearchText(o.label).includes(q) || (o.sublabel && normalizeSearchText(o.sublabel).includes(q)),
    );
  }, [options, query]);

  useEffect(() => {
    if (!open || mobileAnchor === null) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onResize = () => {
      if (window.innerWidth >= 640) {
        setMobileAnchor(null);
        return;
      }
      const vv = window.visualViewport;
      const vh = vv ? vv.height : window.innerHeight;
      const vTop = vv ? vv.offsetTop : 0;
      if (triggerRef.current) {
        const rect = triggerRef.current.getBoundingClientRect();
        const maxModalH = Math.max(170, vh - 24);
        const preferredTop = Math.max(rect.bottom + 6, vTop + 10);
        const top = Math.min(preferredTop, vTop + vh - Math.min(240, maxModalH) - 10);
        const maxHeight = Math.max(160, vTop + vh - top - 10);
        setMobileAnchor({ top: Math.max(vTop + 8, top), maxHeight });
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    window.visualViewport?.addEventListener('resize', onResize);
    window.visualViewport?.addEventListener('scroll', onResize);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onResize);
      window.visualViewport?.removeEventListener('resize', onResize);
      window.visualViewport?.removeEventListener('scroll', onResize);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, mobileAnchor]);

  const handleOpen = () => {
    if (disabled) return;
    const active = document.activeElement as HTMLElement | null;
    if (active && typeof active.blur === 'function') active.blur();
    setQuery('');

    if (typeof window !== 'undefined' && window.innerWidth < 640 && triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      const vv = window.visualViewport;
      const vh = vv ? vv.height : window.innerHeight;
      const vTop = vv ? vv.offsetTop : 0;
      const top = Math.min(Math.max(rect.bottom + 6, vTop + 10), vTop + vh - 220);
      const maxHeight = Math.max(170, vTop + vh - top - 12);
      setMobileAnchor({ top: Math.max(vTop + 8, top), maxHeight });
    } else {
      setMobileAnchor(null);
    }
    setOpen(true);
  };

  const trimmedQuery = query.trim();
  const hasExactMatch = useMemo(
    () =>
      trimmedQuery.length > 0 &&
      options.some((o) => normalizeSearchText(o.label) === normalizeSearchText(trimmedQuery)),
    [options, trimmedQuery],
  );

  const optionsList = (
    <div className="space-y-2">
      {options.length > 5 && (
        <div className="relative flex items-center rounded-md border border-subtle bg-input px-2.5">
          <Search className="h-4 w-4 text-muted" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar..."
            className="min-h-[36px] h-[36px] w-full bg-transparent px-2 text-sm text-primary placeholder:text-muted focus:outline-none"
          />
          {query && (
            <button type="button" onClick={() => setQuery('')} className="text-muted hover:text-primary">
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      )}

      <div className="space-y-1">
        {allowCustomValue && trimmedQuery.length > 0 && !hasExactMatch && (
          <button
            type="button"
            onClick={() => {
              onChange(trimmedQuery.toUpperCase());
              setOpen(false);
            }}
            className="flex min-h-[38px] w-full cursor-pointer items-center justify-between rounded-md border border-dashed border-accent-subtle bg-accent-soft/60 px-3 py-1.5 text-left text-xs font-bold text-accent transition hover:bg-accent-soft"
          >
            <span className="truncate">Usar texto ingresado: "{trimmedQuery.toUpperCase()}"</span>
          </button>
        )}
        {filtered.map((opt) => {
          const isSelected = opt.value === value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => {
                onChange(opt.value);
                setOpen(false);
              }}
              className={`flex min-h-[40px] w-full cursor-pointer items-center justify-between rounded-md px-3 py-1.5 text-left transition sm:px-3.5 ${
                isSelected ? 'bg-accent-soft text-accent' : 'hover:bg-card-elevated text-primary'
              }`}
            >
              <div className="min-w-0 flex-1 space-y-0.5 text-left">
                <div className="flex min-w-0 items-center gap-2">
                  {opt.icon}
                  <span
                    style={opt.labelStyle}
                    className={`truncate text-sm ${opt.labelStyle?.fontWeight ? '' : 'font-semibold'}`}
                  >
                    {opt.label}
                  </span>
                </div>
                {opt.sublabel && <div className="truncate text-xs text-muted">{opt.sublabel}</div>}
              </div>
              {isSelected && <Check className="h-4 w-4 shrink-0" />}
            </button>
          );
        })}
        {filtered.length === 0 && !allowCustomValue && (
          <p className="py-5 text-center text-sm text-muted">Sin resultados para "{query}"</p>
        )}
      </div>
    </div>
  );

  const displayLabel = selected ? selected.label : value ? value : placeholder;

  return (
    <div className={compact ? 'min-w-0 flex-1' : 'space-y-1.5'}>
      {label && (
        <label className="block pl-2.5 text-xs font-semibold uppercase tracking-normal text-muted sm:pl-0">
          {label}
        </label>
      )}
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        onClick={handleOpen}
        className={`flex w-full cursor-pointer items-center justify-between gap-1 border border-subtle bg-input text-left transition hover:border-blue-500/50 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:opacity-50 sm:gap-2 ${
          compact
            ? 'min-h-[36px] h-[36px] rounded px-2 py-1 sm:px-2.5'
            : 'min-h-[48px] rounded-md px-2.5 py-2 sm:px-3.5'
        } ${triggerClassName}`}
      >
        <div className="min-w-0 flex-1 space-y-0.5 text-left">
          <div className="flex min-w-0 items-center gap-1 sm:gap-1.5">
            {selected?.icon}
            <span
              style={selected?.labelStyle}
              className={`truncate ${
                selected?.labelStyle?.fontWeight ? '' : 'font-bold'
              } ${
                selected || value ? 'text-primary' : 'font-normal text-muted/60'
              } ${compact ? 'text-sm' : 'text-[13px] sm:text-sm'}`}
            >
              {displayLabel}
            </span>
          </div>
          {selected?.sublabel && (
            <div className="truncate text-[11px] leading-tight text-muted">{selected.sublabel}</div>
          )}
        </div>
        <ChevronDown className="h-4 w-4 shrink-0 text-muted" />
      </button>

      {open && mobileAnchor !== null && typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[100] bg-black/40 backdrop-blur-[1px]" onClick={() => setOpen(false)}>
            <div
              style={{ top: mobileAnchor.top, maxHeight: mobileAnchor.maxHeight }}
              className="fixed right-[10px] left-[10px] z-[101] flex flex-col overflow-hidden rounded-lg border border-subtle bg-card shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2.5">
                {optionsList}
              </div>
            </div>
          </div>,
          document.body,
        )}

      <Modal open={open && mobileAnchor === null} onClose={() => setOpen(false)} title={label || placeholder}>
        <div className="max-h-72 overflow-y-auto pr-1">{optionsList}</div>
      </Modal>
    </div>
  );
}
