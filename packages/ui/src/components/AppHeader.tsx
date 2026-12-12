import type { ReactNode } from 'react';
import { ThemeToggleButton } from './ThemeToggleButton.tsx';

interface AppHeaderProps {
  title: string;
  subtitle?: string;
  badge?: ReactNode;
  rightSlot?: ReactNode;
  onLogoClick?: () => void;
  logoSpinning?: boolean;
  logoTitle?: string;
}

export function AppHeader({
  title,
  subtitle,
  badge,
  rightSlot,
  onLogoClick,
  logoSpinning = false,
  logoTitle = 'Actualizar tasas',
}: AppHeaderProps) {
  const logoImage = (
    <div className="relative flex h-8 w-8 shrink-0 items-center justify-center">
      {logoSpinning && (
        <span
          aria-hidden="true"
          className="wc-spinner-ring absolute -inset-1"
        />
      )}
      <img
        src="/logo.webp"
        alt="WCAMBIOS"
        className="h-8 w-8 shrink-0 object-contain"
      />
    </div>
  );

  return (
    <header className="fixed top-0 right-0 left-0 z-30 border-b border-subtle bg-card shadow-xs">
      <div className="mx-auto flex max-w-4xl items-center justify-between gap-2 px-[5px] py-[6px] sm:px-4">
        <div className="flex min-w-0 items-center gap-2">
          {onLogoClick ? (
            <button
              type="button"
              onClick={() => {
                (document.activeElement as HTMLElement | null)?.blur?.();
                onLogoClick();
              }}
              title={logoTitle}
              aria-label={logoTitle}
              className="group relative rounded-lg transition hover:opacity-85 active:scale-95"
            >
              {logoImage}
            </button>
          ) : (
            logoImage
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-sm font-extrabold tracking-tight text-primary sm:text-base">{title}</h1>
              {badge}
            </div>
            {subtitle && <p className="truncate text-[11px] font-medium text-muted">{subtitle}</p>}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <ThemeToggleButton />
          {rightSlot}
        </div>
      </div>
    </header>
  );
}
