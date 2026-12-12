import type { ReactNode } from 'react';

interface SectionCardProps {
  title: ReactNode;
  icon?: ReactNode;
  subtitle?: ReactNode;
  badge?: ReactNode;
  actions?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}

/** Tarjeta estructural unificada con cabecera diferenciada, cuerpo y pie opcional para Claro/Oscuro. */
export function SectionCard({
  title,
  icon,
  subtitle,
  badge,
  actions,
  footer,
  children,
  className = '',
  bodyClassName = 'space-y-2',
}: SectionCardProps) {
  return (
    <section className={`overflow-hidden rounded-2xl surface-card ${className}`}>
      <header className="surface-card-header flex flex-col items-stretch gap-1.5 p-[5px] sm:flex-row sm:items-center sm:justify-between sm:gap-2.5 sm:px-4 sm:py-2.5">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {icon}
            <h2 className="text-base font-extrabold text-primary">{title}</h2>
            {badge}
          </div>
          {subtitle && <div className="mt-0.5 text-[11px] text-muted">{subtitle}</div>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-1.5 sm:shrink-0 sm:justify-end sm:gap-2">{actions}</div>}
      </header>
      <div className={`p-[5px] sm:p-3 ${bodyClassName}`}>{children}</div>
      {footer && <footer className="surface-card-footer p-[5px] sm:px-4 sm:py-2.5">{footer}</footer>}
    </section>
  );
}
