import type { ReactNode } from 'react';

interface SectionCardProps {
  title: ReactNode;
  icon?: ReactNode;
  subtitle?: ReactNode;
  badge?: ReactNode;
  actions?: ReactNode;
  actionsAlign?: 'start' | 'end';
  footer?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  scrollableBody?: boolean;
  hideHeader?: boolean;
}

/** Tarjeta estructural unificada con cabecera diferenciada, cuerpo y pie opcional para Claro/Oscuro. */
export function SectionCard({
  title,
  icon,
  subtitle,
  badge,
  actions,
  actionsAlign = 'start',
  footer,
  children,
  className = '',
  bodyClassName = 'space-y-2',
  scrollableBody = false,
  hideHeader = false,
}: SectionCardProps) {
  return (
    <section
      className={`overflow-hidden rounded-lg surface-card ${
        scrollableBody ? 'flex min-h-0 flex-1 flex-col' : ''
      } ${className}`}
    >
      {!hideHeader && (
        <header className="surface-card-header flex shrink-0 flex-col items-stretch gap-1.5 p-[5px] sm:flex-row sm:items-center sm:justify-between sm:gap-2.5 sm:px-4 sm:py-2.5">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              {icon}
              <h2 className="text-base font-extrabold text-primary">{title}</h2>
              {badge}
            </div>
            {subtitle && <div className="mt-0.5 text-[11px] leading-tight text-muted">{subtitle}</div>}
          </div>
          {actions && (
            <div
              className={`flex flex-wrap items-center gap-1.5 sm:shrink-0 sm:justify-end sm:gap-2 ${
                actionsAlign === 'end' ? 'justify-end' : ''
              }`}
            >
              {actions}
            </div>
          )}
        </header>
      )}
      <div
        className={`p-[5px] sm:p-3 ${
          scrollableBody ? 'min-h-0 flex-1 overflow-y-auto overscroll-contain' : ''
        } ${bodyClassName}`}
      >
        {children}
      </div>
      {footer && <footer className="surface-card-footer shrink-0 p-[5px] sm:px-4 sm:py-2.5">{footer}</footer>}
    </section>
  );
}
