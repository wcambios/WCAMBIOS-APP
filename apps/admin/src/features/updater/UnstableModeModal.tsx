import { formatDateTimeCL } from '@wcambios/domain';
import { Button, ErrorDetailModal, Modal, useToast } from '@wcambios/ui';
import { Activity, ShieldAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { PinModal } from '../../components/PinModal.tsx';
import { adminApi } from '../../services/adminApi.ts';
import type { UnstableStatus } from '../../types/admin.ts';
import { buildSyncErrorState, isPinRejectedError, type SyncErrorState } from '../../utils/syncError.ts';

interface UnstableModeModalProps {
  open: boolean;
  onClose: () => void;
  unstable: UnstableStatus;
  onUpdated: () => Promise<void>;
}

const INTERVALS: Array<5 | 10 | 15 | 30> = [5, 10, 15, 30];

export function UnstableModeModal({ open, onClose, unstable, onUpdated }: UnstableModeModalProps) {
  const { showToast } = useToast();
  const [selected, setSelected] = useState<5 | 10 | 15 | 30>(15);
  const [pinMode, setPinMode] = useState<'activate' | 'deactivate' | null>(null);
  const [loading, setLoading] = useState(false);
  const [syncError, setSyncError] = useState<SyncErrorState | null>(null);

  useEffect(() => {
    const valid = INTERVALS.includes(unstable.intervalMinutes as 5 | 10 | 15 | 30)
      ? (unstable.intervalMinutes as 5 | 10 | 15 | 30)
      : 15;
    setSelected(valid);
  }, [unstable.intervalMinutes, open]);

  const handlePinConfirm = async (pin: string) => {
    if (!pinMode) return;
    setLoading(true);
    try {
      if (pinMode === 'activate') {
        await adminApi.activateUnstable(pin, selected);
        await onUpdated();
        showToast(`Modo Tasas Inestables ACTIVADO cada ${selected} min`, 'success');
      } else {
        await adminApi.deactivateUnstable(pin);
        await onUpdated();
        showToast('Modo Tasas Inestables desactivado', 'info');
      }
      setPinMode(null);
      onClose();
    } catch (err) {
      if (pinMode === 'activate' && !isPinRejectedError(err)) {
        setPinMode(null);
        setSyncError(buildSyncErrorState(err, 'Error al Activar Modo Tasas Inestables'));
      } else {
        showToast(err instanceof Error ? err.message : 'Error en Modo Inestable', 'error');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      icon={<Activity className="h-4 w-4 shrink-0 text-amber-500" />}
      title="Modo Tasas Inestables (Cron)"
      maxWidthClass="max-w-md"
    >
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-xs">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
          <p className="text-primary">
            Sincroniza Binance P2P automáticamente, borra tasas manuales, recalcula la matriz y publica a
            calculadora de forma periódica en el Worker de Cloudflare.
          </p>
        </div>

        <div className="space-y-1 rounded-md border border-subtle bg-input p-3 text-xs tabular-nums">
          <div className="flex justify-between">
            <span className="text-muted">Última activación:</span>
            <strong className="text-primary">
              {unstable.activatedAt ? formatDateTimeCL(unstable.activatedAt) : 'Sin registro'}
            </strong>
          </div>
          <div className="flex justify-between">
            <span className="text-muted">Última desactivación:</span>
            <strong className="text-primary">
              {unstable.deactivatedAt ? formatDateTimeCL(unstable.deactivatedAt) : 'Sin registro'}
            </strong>
          </div>
          <div className="flex justify-between">
            <span className="text-muted">Última ejecución Cron:</span>
            <strong className="text-primary">
              {unstable.lastRun ? formatDateTimeCL(unstable.lastRun) : 'Sin registro'}
            </strong>
          </div>
        </div>

        <div className="space-y-1.5">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted">Frecuencia automática</span>
          <div className="grid grid-cols-4 gap-2">
            {INTERVALS.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setSelected(m)}
                className={`min-h-[44px] rounded-md border text-sm font-extrabold tabular-nums transition ${
                  selected === m
                    ? 'selected-subtle shadow-2xs'
                    : 'border-subtle bg-card-elevated text-primary'
                }`}
              >
                {m}m
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-2 sm:grid-cols-2">
          {unstable.active && (
            <Button variant="danger" disabled={loading} onClick={() => setPinMode('deactivate')}>
              Desactivar Cron
            </Button>
          )}
          <Button
            onClick={() => setPinMode('activate')}
            disabled={loading}
            className={unstable.active ? '' : 'sm:col-span-2'}
          >
            <Activity className="h-4 w-4" />
            {unstable.active ? `Re-aplicar (${selected}m)` : `Activar cada ${selected} min`}
          </Button>
        </div>
      </div>

      <PinModal
        open={pinMode !== null}
        onClose={() => {
          if (!loading) setPinMode(null);
        }}
        icon={
          pinMode === 'deactivate' ? (
            <ShieldAlert className="h-4 w-4 shrink-0 text-rose-500" />
          ) : (
            <Activity className="h-4 w-4 shrink-0 text-amber-500" />
          )
        }
        title={pinMode === 'deactivate' ? 'Desactivar Modo Inestable' : 'Confirmar Modo Inestable'}
        description="Ingresa el PIN general de 6 dígitos para confirmar esta operación."
        loading={loading}
        loadingLabel={
          pinMode === 'deactivate'
            ? 'Desactivando Cron de tasas inestables...'
            : `Activando Cron cada ${selected} min...`
        }
        onConfirm={handlePinConfirm}
      />

      <ErrorDetailModal
        open={syncError !== null}
        onClose={() => setSyncError(null)}
        title={syncError?.title || 'Error en Modo Inestable'}
        message={syncError?.message || ''}
        status={syncError?.status}
        code={syncError?.code}
        timestamp={syncError?.timestamp}
        items={syncError?.items}
        rawText={syncError?.rawText}
        retryLabel="Reintentar"
        onRetry={() => {
          setSyncError(null);
          setPinMode('activate');
        }}
      />
    </Modal>
  );
}
