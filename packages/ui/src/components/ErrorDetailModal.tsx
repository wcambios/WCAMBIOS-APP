import { AlertTriangle, Check, Copy, RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { copyToClipboard } from '../utils/clipboard.ts';
import { Button } from './Button.tsx';
import { Modal } from './Modal.tsx';
import { useToast } from './ToastProvider.tsx';

export interface ErrorDetailItem {
  label: string;
  detail: string;
  badge?: string;
}

export interface ErrorDetailModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  message: string;
  status?: number;
  code?: string;
  timestamp?: string;
  items?: ErrorDetailItem[];
  rawText?: string;
  onRetry?: () => void;
  retryLabel?: string;
}

export function ErrorDetailModal({
  open,
  onClose,
  title,
  message,
  status,
  code,
  timestamp,
  items,
  rawText,
  onRetry,
  retryLabel = 'Reintentar',
}: ErrorDetailModalProps) {
  const { showToast } = useToast();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) setCopied(false);
  }, [open]);

  const fullCopyText = rawText || message;

  const handleCopy = async () => {
    const ok = await copyToClipboard(fullCopyText);
    if (ok) {
      setCopied(true);
      showToast('Detalle del error copiado', 'success');
      setTimeout(() => setCopied(false), 2000);
    } else {
      showToast('No se pudo copiar automáticamente; selecciona el texto manualmente', 'error');
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      fullScreenMobile
      desktopInset
      compactHeader
      icon={<AlertTriangle className="h-4 w-4 shrink-0 text-rose-500" />}
      title={title}
      maxWidthClass="max-w-lg"
      footer={
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button variant="secondary" onClick={() => void handleCopy()} className="min-h-[44px] flex-1 sm:flex-none">
            {copied ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
            <span>{copied ? 'Copiado' : 'Copiar error'}</span>
          </Button>
          {onRetry && (
            <Button variant="primary" onClick={onRetry} className="min-h-[44px] flex-1 sm:flex-none">
              <RefreshCw className="h-4 w-4" />
              <span>{retryLabel}</span>
            </Button>
          )}
          <Button
            variant={onRetry ? 'secondary' : 'primary'}
            onClick={onClose}
            className="min-h-[44px] flex-1 sm:flex-none"
          >
            Cerrar
          </Button>
        </div>
      }
    >
      <div className="space-y-3">
        {(timestamp || status !== undefined || code) && (
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] tabular-nums">
            {timestamp && (
              <span className="rounded-md border border-subtle bg-input px-2 py-0.5 font-semibold text-muted">
                {timestamp}
              </span>
            )}
            {status !== undefined && status > 0 && (
              <span className="rounded-md border border-rose-500/35 bg-rose-500/10 px-2 py-0.5 font-bold text-rose-600 dark:text-rose-400">
                HTTP {status}
              </span>
            )}
            {code && (
              <span className="rounded-md border border-subtle bg-card-elevated px-2 py-0.5 font-mono font-semibold text-primary">
                {code}
              </span>
            )}
          </div>
        )}

        <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs leading-relaxed font-medium text-primary">
          {message}
        </div>

        {items && items.length > 0 && (
          <div className="space-y-1.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-muted">
              Detalle por país / lado ({items.length})
            </div>
            <div className="max-h-52 space-y-1.5 overflow-y-auto pr-0.5">
              {items.map((item, idx) => (
                <div
                  key={`${item.label}-${idx}`}
                  className="surface-subcard flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="truncate font-bold text-primary">{item.label}</div>
                    <div className="break-words text-[11px] text-muted">{item.detail}</div>
                  </div>
                  {item.badge && (
                    <span className="shrink-0 rounded-md border border-rose-500/35 bg-rose-500/10 px-2 py-0.5 text-[11px] font-bold tabular-nums text-rose-600 dark:text-rose-400">
                      {item.badge}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-1">
          <div className="text-[11px] font-bold uppercase tracking-wider text-muted">
            Registro técnico completo (seleccionable)
          </div>
          <pre className="max-h-48 select-text overflow-auto whitespace-pre-wrap break-words rounded-xl border border-subtle bg-input p-3 font-mono text-[11px] leading-relaxed text-primary">
            {fullCopyText}
          </pre>
        </div>
      </div>
    </Modal>
  );
}
