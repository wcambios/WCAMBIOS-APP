import { formatDateTimeCL } from '@wcambios/domain';
import { Button, ErrorDetailModal, IconButton, LoadingOverlay, useBrandLogoUrl, useToast } from '@wcambios/ui';
import { LockKeyhole, RefreshCw, Sparkles, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { PinModal } from './PinModal.tsx';
import { useAdminData } from '../context/AdminDataContext.tsx';
import { adminApi } from '../services/adminApi.ts';
import { buildSyncErrorState, isPinRejectedError, type SyncErrorState } from '../utils/syncError.ts';

interface LogoSyncModalProps {
  open: boolean;
  onClose: () => void;
  onBusyChange: (busy: boolean) => void;
}

export function LogoSyncModal({ open, onClose, onBusyChange }: LogoSyncModalProps) {
  const { lastPublishedAt, lastP2PSyncAt, refreshState } = useAdminData();
  const { showToast } = useToast();
  const { src: logoSrc, handleError: handleLogoError } = useBrandLogoUrl();
  const [busy, setBusy] = useState(false);
  const [syncingBinance, setSyncingBinance] = useState(false);
  const [pinOpen, setPinOpen] = useState(false);
  const [syncError, setSyncError] = useState<SyncErrorState | null>(null);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !pinOpen) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose, pinOpen]);

  const handleServerReload = async () => {
    setBusy(true);
    onBusyChange(true);
    try {
      await refreshState();
      showToast('Tasas recargadas desde el servidor', 'success');
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error recargando tasas', 'error');
    } finally {
      setBusy(false);
      onBusyChange(false);
    }
  };

  const handleBinanceSync = async (pin: string) => {
    setBusy(true);
    setSyncingBinance(true);
    onBusyChange(true);
    try {
      await adminApi.syncBinance(pin);
      await refreshState();
      setPinOpen(false);
      onClose();
      showToast('Binance P2P y matriz recalculados correctamente', 'success');
    } catch (err) {
      if (isPinRejectedError(err)) {
        showToast(err instanceof Error ? err.message : 'PIN general incorrecto', 'error');
      } else {
        setPinOpen(false);
        setSyncError(buildSyncErrorState(err, 'Error al Sincronizar Binance P2P'));
      }
    } finally {
      setSyncingBinance(false);
      setBusy(false);
      onBusyChange(false);
    }
  };

  if (!open || typeof document === 'undefined') return null;

  return (
    <>
      {createPortal(
        <div className="fixed inset-0 z-[100] flex bg-black/60" onClick={onClose}>
          <aside
            className="flex h-dvh w-[75vw] max-w-xs flex-col border-r border-subtle bg-card shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-subtle px-4 py-3">
              <div className="flex items-center gap-2.5">
                <img
                  src={logoSrc}
                  alt="WCAMBIOS ADMIN"
                  onError={handleLogoError}
                  className="h-8 w-8 shrink-0 rounded object-contain"
                />
                <span className="text-sm font-extrabold tracking-tight text-primary">WCAMBIOS ADMIN</span>
              </div>
              <IconButton variant="ghost" size="md" onClick={onClose} aria-label="Cerrar menú">
                <X className="h-5 w-5" />
              </IconButton>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-4">
              <div>
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-muted">
                  Actualización Rápida de Tasas
                </h2>
                <p className="mt-1 text-xs text-muted">
                  Sincroniza las tasas locales con el servidor o ejecuta una consulta directa a Binance P2P.
                </p>
              </div>

              <div className="space-y-2">
                <Button onClick={() => void handleServerReload()} disabled={busy} className="w-full justify-start">
                  <RefreshCw className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`} />
                  <span>Recargar Tasas del Servidor</span>
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => setPinOpen(true)}
                  disabled={busy}
                  className="w-full justify-start"
                >
                  <Sparkles className="h-4 w-4 text-accent" />
                  <LockKeyhole className="h-3.5 w-3.5 opacity-80" />
                  <span>Sync Binance P2P (PIN)</span>
                </Button>
              </div>

              <div className="rounded-md border border-subtle bg-input p-3 text-xs">
                <div className="text-[11px] text-muted">Último Sync Binance P2P:</div>
                <div className="mt-0.5 font-bold tabular-nums text-primary">{lastP2PSyncAt || 'Sin registro'}</div>
              </div>
            </div>

            <footer className="mt-auto border-t border-subtle px-4 py-3 text-[11px] tabular-nums text-muted">
              <div className="font-bold text-primary">WCAMBIOS 2.0</div>
              <div>Publicado: {lastPublishedAt ? formatDateTimeCL(lastPublishedAt) : 'Sin registro'}</div>
            </footer>
          </aside>
        </div>,
        document.body,
      )}

      <PinModal
        open={pinOpen}
        onClose={() => {
          if (!busy) setPinOpen(false);
        }}
        loading={busy}
        loadingLabel="Conectando con Binance P2P y recalculando tasas..."
        icon={<RefreshCw className="h-4 w-4 shrink-0 text-accent" />}
        title="Autorizar Sync Binance P2P"
        description="Ingresa el PIN general de 6 dígitos para consultar Binance P2P en vivo."
        onConfirm={handleBinanceSync}
      />

      <ErrorDetailModal
        open={syncError !== null}
        onClose={() => setSyncError(null)}
        title={syncError?.title || 'Error de Sincronización'}
        message={syncError?.message || ''}
        status={syncError?.status}
        code={syncError?.code}
        timestamp={syncError?.timestamp}
        items={syncError?.items}
        rawText={syncError?.rawText}
        retryLabel="Reintentar Sync"
        onRetry={() => {
          setSyncError(null);
          setPinOpen(true);
        }}
      />

      <LoadingOverlay
        open={busy && !pinOpen}
        label={syncingBinance ? 'Conectando con Binance P2P y recalculando tasas...' : 'Recargando tasas desde el servidor...'}
      />
    </>
  );
}
