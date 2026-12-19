import { formatNumberEsCL, formatValueForEsCLInput, parseEsCLNumber } from '@wcambios/domain';
import { Button, CurrencyInput, Modal } from '@wcambios/ui';
import { Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';

interface ManualRateModalProps {
  open: boolean;
  onClose: () => void;
  routeLabel: string;
  publishedRate: number;
  currentManualRate: number | null;
  onApply: (rate: number | null) => void;
}

export function ManualRateModal({
  open,
  onClose,
  routeLabel,
  publishedRate,
  currentManualRate,
  onApply,
}: ManualRateModalProps) {
  const [raw, setRaw] = useState('');

  useEffect(() => {
    if (open) {
      setRaw(currentManualRate ? formatValueForEsCLInput(currentManualRate, 8) : '');
    }
  }, [open, currentManualRate]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const parsed = parseEsCLNumber(raw);
    onApply(parsed !== null && parsed > 0 ? parsed : null);
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title="Tasa Manual Temporal" maxWidthClass="max-w-sm">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="rounded-md border border-subtle bg-input p-3 text-xs">
          <div className="font-bold text-primary">{routeLabel}</div>
          <div className="mt-0.5 text-muted">
            Tasa publicada actual:{' '}
            <strong className="tabular-nums text-accent">{formatNumberEsCL(publishedRate, 2, 10)}</strong>
          </div>
          <p className="mt-1 text-[11px] text-muted">
            Solo afecta esta calculadora en tu navegador; no modifica las tasas publicadas ni las de clientes.
          </p>
        </div>

        <CurrencyInput
          label="Ingresa tasa temporal"
          value={raw}
          onChange={setRaw}
          onClear={() => setRaw('')}
          liveFormat
          maxDecimals={8}
          placeholder="Ej: 0,965"
        />

        <div className="flex gap-2">
          {currentManualRate !== null && (
            <Button
              type="button"
              variant="danger"
              onClick={() => {
                onApply(null);
                onClose();
              }}
              className="px-3"
              title="Quitar tasa manual"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          )}
          <Button type="button" variant="secondary" onClick={onClose} className="flex-1">
            Cancelar
          </Button>
          <Button type="submit" className="flex-1">
            Aplicar Tasa
          </Button>
        </div>
      </form>
    </Modal>
  );
}
