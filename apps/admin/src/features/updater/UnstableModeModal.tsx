import { Button, Modal, useToast } from '@wcambios/ui';
import { Activity, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import { PinModal } from '../../components/PinModal.tsx';
import { adminApi } from '../../services/adminApi.ts';

interface UnstableModeModalProps {
  open: boolean;
  onClose: () => void;
  active: boolean;
  intervalMinutes: number;
  onUpdated: () => Promise<void>;
}

const INTERVALS: Array<5 | 10 | 15 | 30> = [5, 10, 15, 30];

export function UnstableModeModal({
  open,
  onClose,
  active,
  intervalMinutes,
  onUpdated,
}: UnstableModeModalProps) {
  const { showToast } = useToast();
  const [selected, setSelected] = useState<5 | 10 | 15 | 30>(
    (INTERVALS.includes(intervalMinutes as 5 | 10 | 15 | 30) ? intervalMinutes : 15) as 5 | 10 | 15 | 30,
  );
  const [pinOpen, setPinOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleActivate = async (pin: string) => {
    setLoading(true);
    try {
      await adminApi.activateUnstable(pin, selected);
      await onUpdated();
      showToast(`Modo Tasas Inestables ACTIVADO cada ${selected} min`, 'success');
      setPinOpen(false);
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error activando modo inestable', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleDeactivate = async () => {
    setLoading(true);
    try {
      await adminApi.deactivateUnstable();
      await onUpdated();
      showToast('Modo Tasas Inestables desactivado', 'info');
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error al desactivar', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Modo Tasas Inestables (Cron)" maxWidthClass="max-w-md">
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <p className="text-primary">
            Sincroniza Binance P2P automáticamente, borra tasas manuales, recalcula la matriz y publica a
            calculadora de forma periódica en el Worker de Cloudflare.
          </p>
        </div>

        <div className="space-y-1.5">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted">Frecuencia automática</span>
          <div className="grid grid-cols-4 gap-2">
            {INTERVALS.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setSelected(m)}
                className={`min-h-[44px] rounded-xl border text-sm font-extrabold tabular-nums transition ${
                  selected === m
                    ? 'border-emerald-500 bg-accent-soft text-accent'
                    : 'border-subtle bg-card-elevated text-primary'
                }`}
              >
                {m}m
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-2 sm:grid-cols-2">
          {active && (
            <Button variant="danger" disabled={loading} onClick={() => void handleDeactivate()}>
              Desactivar Cron
            </Button>
          )}
          <Button
            onClick={() => setPinOpen(true)}
            disabled={loading}
            className={active ? '' : 'sm:col-span-2'}
          >
            <Activity className="h-4 w-4" />
            {active ? `Re-aplicar (${selected}m)` : `Activar cada ${selected} min`}
          </Button>
        </div>
      </div>

      <PinModal
        open={pinOpen}
        onClose={() => setPinOpen(false)}
        title="Confirmar Modo Inestable"
        loading={loading}
        onConfirm={handleActivate}
      />
    </Modal>
  );
}
