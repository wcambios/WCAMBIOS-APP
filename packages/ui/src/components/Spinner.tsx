import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { registerOverlayMount, useBrandLogoUrl, useOverlayStatus } from '../brandLogo.ts';

interface SpinnerProps {
  label?: string;
  size?: 'sm' | 'md' | 'lg';
  withLogo?: boolean;
  logoSrc?: string;
}

/**
 * Spinner unificado: siempre centrado en pantalla con blur y con el logo dinámico en el centro.
 * Mientras está visible pausa automáticamente el giro del logo de cabecera para no mostrar dos spinners.
 */
export function Spinner({ label = 'Cargando...', logoSrc }: SpinnerProps) {
  return <LoadingOverlay open label={label} logoSrc={logoSrc} />;
}

interface LoadingOverlayProps {
  open: boolean;
  label?: string;
  logoSrc?: string;
}

export function LoadingOverlay({ open, label = 'Procesando...', logoSrc }: LoadingOverlayProps) {
  const { src, handleError } = useBrandLogoUrl(logoSrc);
  const { splashActive } = useOverlayStatus();

  useEffect(() => {
    if (!open || splashActive) return;
    return registerOverlayMount(true);
  }, [open, splashActive]);

  if (!open || splashActive || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-[120] flex flex-col items-center justify-center gap-4 bg-black/75 px-6 backdrop-blur-md"
    >
      <div className="relative flex h-[78px] w-[78px] items-center justify-center">
        <div className="wc-spinner-ring absolute inset-0" />
        <img
          src={src}
          alt="WCAMBIOS"
          onError={handleError}
          className="h-14 w-14 rounded-lg object-contain drop-shadow-md"
        />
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
