import { ArrowLeftRight } from 'lucide-react';

interface SwapButtonProps {
  disabled?: boolean;
  onClick: () => void;
  title?: string;
  ariaLabel?: string;
  className?: string;
}

/** Botón táctil unificado para intercambiar País Origen y País Destino en las calculadoras. */
export function SwapButton({
  disabled = false,
  onClick,
  title = 'Invertir países',
  ariaLabel = 'Invertir países',
  className = '',
}: SwapButtonProps) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      title={title}
      aria-label={ariaLabel}
      className={`mb-0.5 inline-flex min-h-[44px] min-w-[40px] cursor-pointer items-center justify-center rounded-md border border-control bg-button-secondary text-accent shadow-btn transition hover:border-accent-subtle hover:bg-accent-soft active:scale-95 disabled:cursor-not-allowed disabled:opacity-35 sm:min-w-[44px] ${className}`}
    >
      <ArrowLeftRight className="h-4 w-4" />
    </button>
  );
}
