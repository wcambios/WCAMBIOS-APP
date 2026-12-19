import type { InputHTMLAttributes, ReactNode } from 'react';

interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: ReactNode;
  labelClassName?: string;
}

/** Checkbox estilizado unificado con acento azul y área táctil limpia en Claro/Oscuro. */
export function Checkbox({ label, className = '', labelClassName = '', ...rest }: CheckboxProps) {
  return (
    <label
      className={`inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-muted transition hover:text-primary ${labelClassName}`}
    >
      <input
        type="checkbox"
        {...rest}
        className={`h-3.5 w-3.5 cursor-pointer rounded border-subtle accent-blue-600 focus:ring-2 focus:ring-blue-500/30 ${className}`}
      />
      <span>{label}</span>
    </label>
  );
}
