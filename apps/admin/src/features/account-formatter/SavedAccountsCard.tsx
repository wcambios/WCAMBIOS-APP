import { Button, ConfirmModal, IconButton, Input, Modal, Spinner, SubCard } from '@wcambios/ui';
import { BookMarked, Layers, Search, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { PinModal } from '../../components/PinModal.tsx';
import type { SavedAccountRow } from '../../types/admin.ts';

interface SavedAccountsCardProps {
  open: boolean;
  onClose: () => void;
  accounts: SavedAccountRow[];
  loading: boolean;
  copyingSeq: boolean;
  onSelect: (acc: SavedAccountRow) => void;
  onSequentialCopyItem: (acc: SavedAccountRow) => Promise<void>;
  onDeleteOne: (id: string) => Promise<void>;
  onDeleteAll: (pin: string) => Promise<void>;
}

export function SavedAccountsCard({
  open,
  onClose,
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
    <>
      <Modal
        open={open}
        onClose={onClose}
        fullScreenMobile
        desktopInset
        compactHeader
        icon={<BookMarked className="h-4 w-4 shrink-0 text-accent" />}
        title={`Agenda Guardada (${accounts.length})`}
        maxWidthClass="max-w-2xl"
        bodyClassName="flex min-h-0 flex-1 flex-col overflow-hidden p-[5px] sm:p-3"
      >
        <div className="flex shrink-0 items-center gap-1.5 border-b border-subtle pb-1.5 sm:gap-2 sm:pb-2">
          <Input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onClear={() => setSearch('')}
            placeholder="Buscar nombre, banco, cuenta..."
            startAdornment={<Search className="h-4 w-4 text-muted" />}
            containerClassName="min-w-0 flex-1"
            className="rounded-md text-xs font-normal sm:text-xs"
          />
          {accounts.length > 0 && (
            <Button
              variant="secondary"
              onClick={() => setPinDeleteAllOpen(true)}
              className="shrink-0 gap-1 border-rose-500/35 bg-rose-500/10 text-xs font-bold text-rose-500 hover:border-rose-500/50 hover:bg-rose-500/20 hover:text-rose-500"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Borrar todo
            </Button>
          )}
        </div>

        <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto overscroll-contain pt-1.5 pr-0.5 sm:space-y-2 sm:pt-2">
          {loading ? (
            <Spinner label="Cargando agenda..." />
          ) : (
            <>
              {filteredAccounts.map((acc) => (
                <SubCard
                  key={acc.id}
                  headerClassName="px-[5px] py-[5px] sm:px-2.5 sm:py-1.5"
                  bodyClassName="flex items-start justify-between gap-2 p-[5px] sm:p-2"
                  headerLeft={
                    <button
                      type="button"
                      onClick={() => {
                        onSelect(acc);
                        onClose();
                      }}
                      className="w-full cursor-pointer truncate text-left text-sm font-extrabold text-primary transition hover:text-accent"
                    >
                      {acc.title}
                    </button>
                  }
                  headerRight={
                    acc.created_at ? (
                      <span className="text-[10px] tabular-nums text-muted">{acc.created_at}</span>
                    ) : undefined
                  }
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSelect(acc);
                      onClose();
                    }}
                    className="min-w-0 flex-1 cursor-pointer space-y-0.5 text-left leading-tight transition hover:text-accent"
                  >
                    <div className="truncate text-xs font-bold tabular-nums text-accent">{acc.account_number || '-'}</div>
                    <div className="truncate text-xs font-semibold tabular-nums text-primary">{acc.document_number || '-'}</div>
                    <div className="truncate text-xs font-semibold text-primary">{acc.holder_name || '-'}</div>
                    <div className="truncate text-xs text-muted">{acc.bank_name || '-'}</div>
                    {acc.account_type && <div className="truncate text-[11px] font-medium text-muted">{acc.account_type}</div>}
                  </button>
                  <div className="flex shrink-0 flex-col gap-1">
                    <IconButton
                      variant="accentSoft"
                      size="sm"
                      disabled={copyingSeq}
                      onClick={() => void onSequentialCopyItem(acc)}
                      title="Copiado secuencial (300ms)"
                      aria-label="Copiar cuenta secuencialmente"
                    >
                      <Layers className="h-3.5 w-3.5" />
                    </IconButton>
                    <IconButton
                      variant="dangerSoft"
                      size="sm"
                      onClick={() => setConfirmDeleteId(acc.id)}
                      title="Eliminar cuenta"
                      aria-label="Eliminar cuenta"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </IconButton>
                  </div>
                </SubCard>
              ))}
              {filteredAccounts.length === 0 && (
                <p className="py-5 text-center text-xs text-muted">Sin cuentas encontradas</p>
              )}
            </>
          )}
        </div>
      </Modal>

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
        loadingLabel="Borrando toda la agenda de cuentas..."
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
    </>
  );
}
