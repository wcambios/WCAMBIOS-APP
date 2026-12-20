import type { ButtonHTMLAttributes, ReactNode } from 'react';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success' | 'whatsapp';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<Variant, string> = {
  primary: 'bg-[#2548E8] hover:bg-[#1C3AC2] dark:bg-blue-600 dark:hover:bg-blue-500 text-white shadow-sm hover:shadow-md shadow-blue-600/25',
  secondary: 'bg-button-secondary border border-control text-primary shadow-btn hover:border-accent-subtle hover:bg-accent-soft hover:text-accent hover:shadow-sm',
  ghost: 'bg-transparent text-muted hover:bg-accent-soft hover:text-accent',
  danger: 'bg-rose-600 hover:bg-rose-700 dark:hover:bg-rose-500 text-white shadow-sm hover:shadow-md shadow-rose-600/25',
  success: 'bg-emerald-600 hover:bg-emerald-700 dark:hover:bg-emerald-500 text-white shadow-sm hover:shadow-md shadow-emerald-600/25',
  whatsapp: 'bg-[#25D366] hover:bg-[#1DAA55] text-[#052e16] font-bold shadow-sm hover:shadow-md',
};

export function Button({ variant = 'primary', className = '', children, ...rest }: ButtonProps) {
  return (
    <button
      {...rest}
      className={`inline-flex min-h-[36px] cursor-pointer items-center justify-center gap-1.5 rounded-md px-2.5 py-1 text-[13px] font-semibold transition-all duration-150 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 sm:gap-2 sm:px-3.5 sm:text-sm ${VARIANT_CLASSES[variant]} ${className}`}
    >
      {children}
    </button>
  );
}
