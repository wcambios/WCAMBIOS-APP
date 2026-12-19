import { Check, ChevronDown, Copy, Landmark, Search, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Modal } from './Modal.tsx';

function normalizeBankQuery(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

interface BankComboboxProps {
  value: string;
  options: string[];
  onChange: (value: string) => void;
  onCopy: () => void;
  placeholder?: string;
  invalid?: boolean;
}

/** Input autocompletable en vivo (PC y móvil) con modal buscador al pulsar flecha y botón copiar integrado. */
export function BankCombobox({
  value,
  options,
  onChange,
  onCopy,
  placeholder = 'Banco (ej: 0102 BANCO DE VENEZUELA)',
  invalid = false,
}: BankComboboxProps) {
  const [draft, setDraft] = useState(value);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalQuery, setModalQuery] = useState('');
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setDraft(value);
  }, [value]);

  const inlineFiltered = useMemo(() => {
    const q = normalizeBankQuery(draft.trim());
    if (!q) return options;
    return options.filter((opt) => normalizeBankQuery(opt).includes(q));
  }, [options, draft]);

  const modalFiltered = useMemo(() => {
    const q = normalizeBankQuery(modalQuery.trim());
    if (!q) return options;
    return options.filter((opt) => normalizeBankQuery(opt).includes(q));
  }, [options, modalQuery]);

  useEffect(() => {
    if (!dropdownOpen) return;
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
    };
  }, [dropdownOpen]);

  const commitIfListed = (candidate: string) => {
    const clean = candidate.trim();
    if (!clean) {
      onChange('');
      setDraft('');
      return;
    }
    const norm = normalizeBankQuery(clean);
    const exact = options.find((opt) => normalizeBankQuery(opt) === norm);
    if (exact) {
      onChange(exact);
      setDraft(exact);
      return;
    }
    // Si el usuario escribió manualmente un texto que no está en la lista, restaurar el valor previo válido
    setDraft(value);
  };

  return (
    <div ref={wrapperRef} className="relative w-full">
      <div
        className={`relative flex h-[36px] min-h-[36px] w-full items-center rounded-md border bg-input focus-within:border-blue-500 ${
          invalid ? 'border-rose-500/60 bg-rose-500/5' : 'border-subtle'
        }`}
      >
        <input
          type="text"
          value={draft}
          onFocus={() => setDropdownOpen(true)}
          onChange={(e) => {
            setDraft(e.target.value);
            setDropdownOpen(true);
          }}
          onBlur={() => {
            window.setTimeout(() => {
              setDropdownOpen(false);
              commitIfListed(draft);
            }, 140);
          }}
          placeholder={placeholder}
          className={`h-full w-full bg-transparent pl-2.5 text-sm font-semibold placeholder:text-muted/50 focus:outline-none ${
            draft ? 'pr-[84px]' : 'pr-[58px]'
          } ${invalid ? 'text-rose-500' : 'text-primary'}`}
        />

        <div className="absolute right-1 flex items-center gap-0.5">
          {draft && (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setDraft('');
                onChange('');
              }}
              aria-label="Limpiar banco"
              title="Limpiar"
              className="inline-flex min-h-[26px] min-w-[26px] cursor-pointer items-center justify-center rounded text-muted transition hover:bg-card-elevated hover:text-primary"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setDropdownOpen(false);
              setModalQuery('');
              (document.activeElement as HTMLElement | null)?.blur?.();
              setModalOpen(true);
            }}
            aria-label="Seleccione el banco"
            title="Seleccione el banco"
            className="inline-flex min-h-[28px] min-w-[26px] cursor-pointer items-center justify-center rounded text-muted transition hover:bg-card-elevated hover:text-primary"
          >
            <ChevronDown className="h-4 w-4" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={onCopy}
            aria-label="Copiar Banco / Compañía"
            title="Copiar Banco / Compañía"
            className="inline-flex min-h-[28px] min-w-[28px] cursor-pointer items-center justify-center rounded text-muted transition hover:bg-accent-soft hover:text-accent"
          >
            <Copy className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {dropdownOpen && (
        <div className="absolute right-0 left-0 z-50 mt-1 max-h-48 overflow-y-auto overscroll-contain rounded-md border border-subtle bg-card p-1 shadow-xl">
          {inlineFiltered.map((opt) => {
            const active = opt === value;
            return (
              <button
                key={opt}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  onChange(opt);
                  setDraft(opt);
                  setDropdownOpen(false);
                }}
                className={`flex min-h-[36px] w-full cursor-pointer items-center justify-between gap-2 rounded px-2.5 py-1 text-left text-xs font-semibold transition ${
                  active ? 'bg-accent-soft text-accent' : 'text-primary hover:bg-card-elevated'
                }`}
              >
                <span className="truncate">{opt}</span>
                {active && <Check className="h-3.5 w-3.5 shrink-0" />}
              </button>
            );
          })}
          {inlineFiltered.length === 0 && (
            <div className="px-2.5 py-3 text-center text-xs text-muted">
              Sin coincidencias en la lista de bancos
            </div>
          )}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        compactHeader
        icon={<Landmark className="h-4 w-4 shrink-0 text-accent" />}
        title="Seleccione el banco"
        maxWidthClass="max-w-md"
        bodyClassName="flex min-h-0 flex-1 flex-col overflow-hidden p-[5px] sm:p-3"
      >
        <div className="shrink-0 border-b border-subtle pb-1.5 sm:pb-2">
          <div className="relative flex h-[36px] min-h-[36px] items-center rounded-md border border-subtle bg-input px-2.5">
            <Search className="h-4 w-4 shrink-0 text-muted" />
            <input
              type="text"
              value={modalQuery}
              onChange={(e) => setModalQuery(e.target.value)}
              placeholder="Buscar código o nombre (ej: 0102, Venezuela)..."
              className="h-full w-full bg-transparent px-2 text-xs font-semibold text-primary placeholder:text-muted/60 focus:outline-none sm:text-sm"
            />
            {modalQuery && (
              <button
                type="button"
                onClick={() => setModalQuery('')}
                aria-label="Limpiar búsqueda"
                className="inline-flex min-h-[26px] min-w-[26px] cursor-pointer items-center justify-center rounded text-muted hover:bg-card-elevated hover:text-primary"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain pt-1.5 pr-0.5">
          {modalFiltered.map((opt) => {
            const isSelected = opt === value;
            return (
              <button
                key={opt}
                type="button"
                onClick={() => {
                  onChange(opt);
                  setDraft(opt);
                  setModalOpen(false);
                }}
                className={`flex min-h-[38px] w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-xs font-semibold transition sm:text-sm ${
                  isSelected ? 'bg-accent-soft text-accent' : 'text-primary hover:bg-card-elevated'
                }`}
              >
                <span className="truncate">{opt}</span>
                {isSelected && <Check className="h-4 w-4 shrink-0" />}
              </button>
            );
          })}
          {modalFiltered.length === 0 && (
            <p className="py-5 text-center text-xs text-muted">Sin resultados para "{modalQuery}"</p>
          )}
        </div>
      </Modal>
    </div>
  );
}
