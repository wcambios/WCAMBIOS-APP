import type { ReactNode } from 'react';

interface SubCardProps {
  headerLeft: ReactNode;
  headerRight?: ReactNode;
  footer?: ReactNode;
  active?: boolean;
  children: ReactNode;
  className?: string;
  headerClassName?: string;
  bodyClassName?: string;
}

/** Sub-tarjeta unificada con cabecera diferenciada, cuerpo y pie opcional en Claro/Oscuro. */
export function SubCard({
  headerLeft,
  headerRight,
  footer,
  active = false,
  children,
  className = '',
  headerClassName = '',
  bodyClassName = 'p-[5px] sm:p-2.5',
}: SubCardProps) {
  return (
    <div
      className={`flex flex-col overflow-hidden rounded-md surface-subcard ${
        active ? 'border-accent-subtle' : ''
      } ${className}`}
    >
      <div className={`surface-subcard-header flex items-center justify-between gap-2 px-[5px] py-[5px] sm:px-2.5 sm:py-1.5 ${headerClassName}`}>
        <div className="min-w-0 flex-1">{headerLeft}</div>
        {headerRight && <div className="flex shrink-0 items-center gap-1.5">{headerRight}</div>}
      </div>
      <div className={bodyClassName}>{children}</div>
      {footer && <div className="surface-card-footer mt-auto flex gap-2 px-[5px] py-[5px] sm:px-2.5 sm:py-1.5">{footer}</div>}
    </div>
  );
}
