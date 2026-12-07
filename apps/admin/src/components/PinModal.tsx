import { Button, Modal } from '@wcambios/ui';
import { KeyRound } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';

interface PinModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  description?: string;
  loading?: boolean;
  onConfirm: (pin: string) => Promise<void> | void;
}

export function PinModal({
  open,
  onClose,
  title = 'Verificación de Seguridad',
  description = 'Ingresa el PIN operativo de 6 dígitos para continuar.',
  loading = false,
  onConfirm,
}: PinModalProps) {
  const [pin, setPin] = useState('');

  useEffect(() => {
    if (open) setPin('');
  }, [open]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (pin.length !== 6) return;
    await onConfirm(pin);
  };

  return (
    <Modal open={open} onClose={onClose} title={title} maxWidthClass="max-w-sm">
      <form onSubmit={handleSubmit} className="space-y-4">
        <p className="text-xs text-muted">{description}</p>
        <div className="flex items-center rounded-xl border border-subtle bg-input px-3 focus-within:border-emerald-500">
          <KeyRound className="h-4 w-4 text-muted" />
          <input
            type="password"
            inputMode="numeric"
            maxLength={6}
            autoFocus
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="000000"
            className="min-h-[48px] w-full bg-transparent px-3 text-center text-xl font-extrabold tracking-[0.4em] tabular-nums text-primary focus:outline-none"
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={loading || pin.length !== 6}>
            {loading ? 'Validando...' : 'Confirmar'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
