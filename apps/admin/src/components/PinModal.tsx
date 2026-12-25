import { Button, Input, LoadingOverlay, Modal } from '@wcambios/ui';
import { KeyRound } from 'lucide-react';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';

interface PinModalProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  icon?: ReactNode;
  description?: string;
  loading?: boolean;
  loadingLabel?: string;
  onConfirm: (pin: string) => Promise<void> | void;
}

export function PinModal({
  open,
  onClose,
  title = 'Verificación de Seguridad',
  icon,
  description = 'Ingresa el PIN operativo de 6 dígitos para continuar.',
  loading = false,
  loadingLabel = 'Verificando PIN y ejecutando operación...',
  onConfirm,
}: PinModalProps) {
  const [pin, setPin] = useState('');

  useEffect(() => {
    if (open) setPin('');
  }, [open]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (loading || pin.length !== 6) return;
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    await onConfirm(pin);
  };

  return (
    <Modal
      open={open}
      onClose={loading ? () => {} : onClose}
      closeOnBackdrop={!loading}
      title={title}
      icon={icon ?? <KeyRound className="h-4 w-4 shrink-0 text-accent" />}
      maxWidthClass="max-w-sm"
      keyboardAware
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <p className="text-xs text-muted">{description}</p>
        <Input
          type="password"
          inputMode="numeric"
          maxLength={6}
          autoFocus
          disabled={loading}
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
          placeholder="000000"
          startAdornment={<KeyRound className="h-4 w-4 text-muted" />}
          className="rounded-md px-8 text-center text-xl font-extrabold tracking-[0.4em] sm:text-xl"
        />
        <div className="grid grid-cols-2 gap-2">
          <Button type="button" variant="secondary" disabled={loading} onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={loading || pin.length !== 6}>
            {loading ? 'Validando...' : 'Confirmar'}
          </Button>
        </div>
      </form>
      <LoadingOverlay open={open && loading} label={loadingLabel} />
    </Modal>
  );
}
