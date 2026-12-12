import { ConfirmModal, Input, SectionCard, Spinner } from '@wcambios/ui';
import { BookMarked, Layers, Search, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { PinModal } from '../../components/PinModal.tsx';
import type { SavedAccountRow } from '../../types/admin.ts';

interface SavedAccountsCardProps {
  accounts: SavedAccountRow[];
  loading: boolean;
  copyingSeq: boolean;
  onSelect: (acc: SavedAccountRow) => void;
  onSequentialCopyItem: (acc: SavedAccountRow) => Promise<void>;
  onDeleteOne: (id: string) => Promise<void>;
  onDeleteAll: (pin: string) => Promise<void>;
}

export function SavedAccountsCard({
  accounts,
  loading,
  copyingSeq,
  onSelect,
  onSequentialCopyItem,
  onDeleteOne,
  onDeleteAll,
}: SavedAccountsCardProps) {
  const [search, setSearch] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [pinDeleteAllOpen, setPinDeleteAllOpen] = useState(false);
  const [deletingAll, setDeletingAll] = useState(false);

  const filteredAccounts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return accounts;
    return accounts.filter(
      (a) =>
        a.title.toLowerCase().includes(q) ||
        a.bank_name.toLowerCase().includes(q) ||
        a.account_number.toLowerCase().includes(q) ||
        a.document_number.toLowerCase().includes(q) ||
        a.holder_name.toLowerCase().includes(q) ||
        a.account_type.toLowerCase().includes(q),
    );
  }, [accounts, search]);

  return (
    <SectionCard
      title={`Agenda Guardada (${accounts.length})`}
      icon={<BookMarked className="h-4 w-4 shrink-0 text-accent" />}
      actions={
        <>
          <Input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar nombre, banco, cuenta..."
            startAdornment={<Search className="h-4 w-4 text-muted" />}
            className="rounded-xl text-xs font-normal sm:text-xs"
          />
          {accounts.length > 0 && (
            <button
              type="button"
              onClick={() => setPinDeleteAllOpen(true)}
              className="inline-flex min-h-[38px] cursor-pointer items-center gap-1 rounded-xl border border-rose-500/35 bg-rose-500/10 px-2.5 text-xs font-bold text-rose-500 shadow-btn transition hover:bg-rose-500/20"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Borrar todo
            </button>
          )}
        </>
      }
    >
      {loading ? (
        <Spinner label="Cargando agenda..." />
      ) : (
        <div className="space-y-2.5">
          {filteredAccounts.map((acc) => (
            <div
              key={acc.id}
              className="overflow-hidden rounded-xl surface-subcard"
            >
              <div className="surface-subcard-header flex items-center justify-between gap-2 px-3 py-2">
                <button
                  type="button"
                  onClick={() => onSelect(acc)}
                  className="min-w-0 flex-1 cursor-pointer truncate text-left text-sm font-extrabold text-primary transition hover:text-accent"
                >
                  {acc.title}
                </button>
                {acc.created_at && (
                  <span className="shrink-0 text-[10px] tabular-nums text-muted">{acc.created_at}</span>
                )}
              </div>
              <div className="flex items-start justify-between gap-2 p-3">
                <button
                  type="button"
                  onClick={() => onSelect(acc)}
                  className="min-w-0 flex-1 cursor-pointer space-y-0.5 text-left transition hover:text-accent"
                >
                  <div className="text-xs font-semibold text-primary">{acc.holder_name}</div>
                  <div className="truncate text-xs text-muted">
                    {acc.bank_name} {acc.account_type ? `· ${acc.account_type}` : ''}
                  </div>
                  <div className="text-xs font-semibold tabular-nums text-accent">
                    {acc.account_number} {acc.document_number ? `· Doc ${acc.document_number}` : ''}
                  </div>
                </button>
                <div className="flex shrink-0 flex-col gap-1.5">
                  <button
                    type="button"
                    disabled={copyingSeq}
                    onClick={() => void onSequentialCopyItem(acc)}
                    title="Copiado secuencial (300ms)"
                    aria-label="Copiar cuenta secuencialmente"
                    className="inline-flex min-h-[34px] min-w-[34px] cursor-pointer items-center justify-center rounded-lg border border-accent-subtle bg-accent-soft text-accent shadow-btn transition hover:opacity-80 disabled:opacity-50"
                  >
                    <Layers className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(acc.id)}
                    title="Eliminar cuenta"
                    aria-label="Eliminar cuenta"
                    className="inline-flex min-h-[34px] min-w-[34px] cursor-pointer items-center justify-center rounded-lg border border-rose-500/25 text-rose-500 transition hover:bg-rose-500/15"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
          {filteredAccounts.length === 0 && (
            <p className="py-5 text-center text-xs text-muted">Sin cuentas encontradas</p>
          )}
        </div>
      )}

      <ConfirmModal
        open={confirmDeleteId !== null}
        onClose={() => setConfirmDeleteId(null)}
        title="¿Eliminar cuenta guardada?"
        description="Esta cuenta se eliminará permanentemente de la agenda en D1."
        confirmLabel="Eliminar"
        onConfirm={async () => {
          if (confirmDeleteId) await onDeleteOne(confirmDeleteId);
          setConfirmDeleteId(null);
        }}
      />

      <PinModal
        open={pinDeleteAllOpen}
        onClose={() => {
          if (!deletingAll) setPinDeleteAllOpen(false);
        }}
        loading={deletingAll}
        icon={<Trash2 className="h-4 w-4 shrink-0 text-rose-500" />}
        title="Borrar Toda la Agenda"
        description="Se eliminarán TODAS las cuentas guardadas de la base de datos. Ingresa el PIN general de 6 dígitos para confirmar."
        onConfirm={async (pin) => {
          setDeletingAll(true);
          try {
            await onDeleteAll(pin);
            setPinDeleteAllOpen(false);
          } catch {
            // El toast de error lo gestiona el llamador y se conserva abierto el PinModal
          } finally {
            setDeletingAll(false);
          }
        }}
      />
    </SectionCard>
  );
}
