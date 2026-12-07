import { Check, ChevronDown, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Modal } from './Modal.tsx';

export interface SelectOption {
  value: string;
  label: string;
  sublabel?: string;
}

interface SearchableSelectProps {
  label?: string;
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
}

export function SearchableSelect({
  label,
  value,
  options,
  onChange,
  placeholder = 'Seleccionar...',
  disabled = false,
}: SearchableSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const selected = useMemo(() => options.find((opt) => opt.value === value), [options, value]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) => o.label.toLowerCase().includes(q) || (o.sublabel && o.sublabel.toLowerCase().includes(q)),
    );
  }, [options, query]);

  const handleOpen = () => {
    if (disabled) return;
    const active = document.activeElement as HTMLElement | null;
    if (active && typeof active.blur === 'function') active.blur();
    setQuery('');
    setOpen(true);
  };

  return (
    <div className="space-y-1.5">
      {label && <label className="block text-xs font-semibold uppercase tracking-wider text-muted">{label}</label>}
      <button
        type="button"
        disabled={disabled}
        onClick={handleOpen}
        className="flex min-h-[48px] w-full items-center justify-between gap-2 rounded-xl border border-subtle bg-input px-3.5 py-2 text-left transition hover:border-emerald-500/50 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 disabled:opacity-50"
      >
        <div className="min-w-0">
          <div className="truncate text-sm font-bold text-primary">{selected ? selected.label : placeholder}</div>
          {selected?.sublabel && <div className="truncate text-[11px] text-muted">{selected.sublabel}</div>}
        </div>
        <ChevronDown className="h-4 w-4 shrink-0 text-muted" />
      </button>

      <Modal open={open} onClose={() => setOpen(false)} title={label || placeholder}>
        <div className="space-y-3">
          {options.length > 5 && (
            <div className="relative flex items-center rounded-xl border border-subtle bg-input px-3">
              <Search className="h-4 w-4 text-muted" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar..."
                className="min-h-[44px] w-full bg-transparent px-2.5 text-sm text-primary placeholder:text-muted focus:outline-none"
              />
              {query && (
                <button type="button" onClick={() => setQuery('')} className="text-muted hover:text-primary">
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          )}

          <div className="max-h-72 space-y-1 overflow-y-auto pr-1">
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
                  className={`flex min-h-[46px] w-full items-center justify-between rounded-xl px-3.5 py-2 text-left transition ${
                    isSelected ? 'bg-accent-soft text-accent' : 'hover:bg-card-elevated text-primary'
                  }`}
                >
                  <div>
                    <div className="text-sm font-semibold">{opt.label}</div>
                    {opt.sublabel && <div className="text-xs text-muted">{opt.sublabel}</div>}
                  </div>
                  {isSelected && <Check className="h-4 w-4 shrink-0" />}
                </button>
              );
            })}
            {filtered.length === 0 && (
              <p className="py-6 text-center text-sm text-muted">Sin resultados para "{query}"</p>
            )}
          </div>
        </div>
      </Modal>
    </div>
  );
}
