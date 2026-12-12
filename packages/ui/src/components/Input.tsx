import type { InputHTMLAttributes, ReactNode } from 'react';

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  startAdornment?: ReactNode;
  endAdornment?: ReactNode;
  containerClassName?: string;
}

/** Input base unificado (38px de altura) para mantener consistencia visual en Claro/Oscuro. */
export function Input({
  startAdornment,
  endAdornment,
  containerClassName = '',
  className = '',
  ...rest
}: InputProps) {
  const baseClass =
    'min-h-[38px] h-[38px] w-full rounded-lg border border-subtle bg-input px-2 py-1 text-base font-bold tabular-nums text-primary placeholder:text-muted/50 focus:border-blue-500 focus:outline-none disabled:opacity-50 sm:text-lg';

  if (startAdornment || endAdornment) {
    return (
      <div className={`relative flex w-full items-center ${containerClassName}`}>
        {startAdornment && <div className="pointer-events-none absolute left-2.5 flex items-center">{startAdornment}</div>}
        <input
          {...rest}
          className={`${baseClass} ${startAdornment ? 'pl-8' : ''} ${endAdornment ? 'pr-8' : ''} ${className}`}
        />
        {endAdornment && <div className="absolute right-1 flex items-center">{endAdornment}</div>}
      </div>
    );
  }

  return <input {...rest} className={`${baseClass} ${className}`} />;
}
