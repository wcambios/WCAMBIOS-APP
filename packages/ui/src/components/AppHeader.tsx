import type { ReactNode } from 'react';
import { ThemeToggleButton } from './ThemeToggleButton.tsx';

interface AppHeaderProps {
  title: string;
  subtitle?: string;
  badge?: ReactNode;
  rightSlot?: ReactNode;
}

export function AppHeader({ title, subtitle, badge, rightSlot }: AppHeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-subtle bg-card/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-4xl items-center justify-between gap-2 px-3 py-2.5 sm:px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <img
            src="/logo.webp"
            alt="WCAMBIOS"
            className="h-10 w-10 shrink-0 rounded-xl border border-subtle object-contain bg-[#0B0F17] p-0.5"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-sm font-extrabold tracking-tight text-primary sm:text-base">{title}</h1>
              {badge}
            </div>
            {subtitle && <p className="truncate text-[11px] font-medium text-muted">{subtitle}</p>}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <ThemeToggleButton />
          {rightSlot}
        </div>
      </div>
    </header>
  );
}
