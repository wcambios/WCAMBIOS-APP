import { createPortal } from 'react-dom';

interface SpinnerProps {
  label?: string;
  size?: 'sm' | 'md' | 'lg';
  withLogo?: boolean;
}

export function Spinner({ label, size = 'md', withLogo = false }: SpinnerProps) {
  const ringSize =
    size === 'sm' ? 'h-7 w-7' : size === 'lg' ? 'h-16 w-16' : 'h-11 w-11';
  const logoSize =
    size === 'sm' ? 'h-4 w-4' : size === 'lg' ? 'h-11 w-11' : 'h-7 w-7';

  return (
    <div className="flex flex-col items-center justify-center gap-2.5 py-6 text-muted">
      <div className={`relative flex items-center justify-center ${ringSize}`}>
        <div className="wc-spinner-ring absolute inset-0" />
        {withLogo && (
          <img src="/logo.webp" alt="WCAMBIOS" className={`${logoSize} object-contain`} />
        )}
      </div>
      {label && <span className="text-center text-xs font-semibold">{label}</span>}
    </div>
  );
}

interface LoadingOverlayProps {
  open: boolean;
  label?: string;
}

export function LoadingOverlay({ open, label = 'Procesando...' }: LoadingOverlayProps) {
  if (!open || typeof document === 'undefined') return null;
  return createPortal(
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-[120] flex flex-col items-center justify-center gap-4 bg-black/75 px-6 backdrop-blur-md"
    >
      <div className="relative flex h-[78px] w-[78px] items-center justify-center">
        <div className="wc-spinner-ring absolute inset-0" />
        <img src="/logo.webp" alt="WCAMBIOS" className="h-14 w-14 object-contain drop-shadow-md" />
      </div>
      {label && (
        <p className="max-w-xs text-center text-sm font-bold text-white drop-shadow-xs">
          {label}
        </p>
      )}
    </div>,
    document.body,
  );
}
