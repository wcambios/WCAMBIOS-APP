import type { ButtonHTMLAttributes, ReactNode } from 'react';

type IconButtonVariant = 'secondary' | 'accentSoft' | 'dangerSoft' | 'whatsappSoft' | 'ghost';
type IconButtonSize = 'xs' | 'sm' | 'md';

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: IconButtonVariant;
  size?: IconButtonSize;
  children: ReactNode;
}

const ICON_VARIANT_CLASSES: Record<IconButtonVariant, string> = {
  secondary:
    'border border-control bg-button-secondary text-muted shadow-btn hover:border-accent-subtle hover:bg-accent-soft hover:text-accent',
  accentSoft: 'border border-accent-subtle bg-accent-soft text-accent shadow-btn hover:opacity-80',
  dangerSoft: 'border border-rose-500/25 text-rose-500 hover:bg-rose-500/15',
  whatsappSoft:
    'border border-[#25D366]/35 bg-[#25D366]/15 text-[#169C46] shadow-btn hover:bg-[#25D366]/30 dark:text-[#25D366]',
  ghost: 'text-muted hover:bg-accent-soft hover:text-accent',
};

const ICON_SIZE_CLASSES: Record<IconButtonSize, string> = {
  xs: 'min-h-[28px] min-w-[28px] p-1 rounded',
  sm: 'min-h-[34px] min-w-[34px] rounded',
  md: 'min-h-[36px] min-w-[36px] rounded-md',
};

/** Botón compacto cuadrado para acciones rápidas (copiar, eliminar, mover, cerrar, WhatsApp). */
export function IconButton({
  variant = 'secondary',
  size = 'sm',
  type = 'button',
  className = '',
  children,
  ...rest
}: IconButtonProps) {
  return (
    <button
      type={type}
      {...rest}
      className={`inline-flex cursor-pointer items-center justify-center transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 ${ICON_SIZE_CLASSES[size]} ${ICON_VARIANT_CLASSES[variant]} ${className}`}
    >
      {children}
    </button>
  );
}
