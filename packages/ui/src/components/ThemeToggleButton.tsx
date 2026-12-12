import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../ThemeProvider.tsx';

export function ThemeToggleButton({ className = '' }: { className?: string }) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
      title={isDark ? 'Modo Claro' : 'Modo Oscuro'}
      className={`inline-flex min-h-[38px] min-w-[38px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-control bg-button-secondary px-2 text-xs font-semibold text-primary shadow-btn transition hover:border-accent-subtle hover:bg-accent-soft active:scale-95 sm:px-2.5 ${className}`}
    >
      {isDark ? <Sun className="h-4 w-4 shrink-0 text-amber-400" /> : <Moon className="h-4 w-4 shrink-0 text-indigo-600" />}
      <span className="hidden leading-none sm:inline">{isDark ? 'Claro' : 'Oscuro'}</span>
    </button>
  );
}
