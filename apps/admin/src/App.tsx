import { formatDateTimeCL } from '@wcambios/domain';
import { AppHeader, Modal, Spinner, ThemeProvider, ToastProvider } from '@wcambios/ui';
import {
  Activity,
  Calculator,
  CandlestickChart,
  CreditCard,
  Image as ImageIcon,
  ListChecks,
  LogOut,
  MoreHorizontal,
  RefreshCw,
  Settings,
  SlidersHorizontal,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { MasterLoginScreen } from './components/MasterLoginScreen.tsx';
import { AdminDataProvider, useAdminData } from './context/AdminDataContext.tsx';
import { AccountFormatterView } from './features/account-formatter/AccountFormatterView.tsx';
import { AdminCalculatorView } from './features/calculator/AdminCalculatorView.tsx';
import { DailyRatesView } from './features/daily-rates/DailyRatesView.tsx';
import { FlyersView } from './features/flyers/FlyersView.tsx';
import { SettingsView } from './features/settings/SettingsView.tsx';
import { TradingPlaceholderView } from './features/trading/TradingPlaceholderView.tsx';
import { UpdaterView } from './features/updater/UpdaterView.tsx';
import { adminApi, getStoredToken, setStoredToken } from './services/adminApi.ts';
import type { AdminTab } from './types/admin.ts';

function AdminShell({ onLogout }: { onLogout: () => void }) {
  const { lastPublishedAt, unstable, loading, refreshState } = useAdminData();
  const [tab, setTab] = useState<AdminTab>('calculator');
  const [moreOpen, setMoreOpen] = useState(false);

  const isMoreActive = tab === 'daily-rates' || tab === 'settings' || tab === 'trading';

  const selectTab = (nextTab: AdminTab) => {
    setTab(nextTab);
    window.scrollTo({ top: 0 });
  };

  return (
    <div className="min-h-dvh bg-app pb-28 text-primary">
      <AppHeader
        title="WCAMBIOS Admin"
        subtitle={lastPublishedAt ? `Publicado: ${formatDateTimeCL(lastPublishedAt)}` : 'Panel Operativo 2.0'}
        badge={
          unstable.active ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-400">
              <Activity className="h-3 w-3" /> {unstable.intervalMinutes}m
            </span>
          ) : undefined
        }
        rightSlot={
          <>
            <button
              type="button"
              onClick={() => void refreshState()}
              aria-label="Sincronizar panel"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-subtle bg-card-elevated text-muted hover:text-primary"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onLogout}
              aria-label="Cerrar sesión"
              title="Cerrar sesión"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-subtle bg-card-elevated text-rose-400 hover:bg-rose-500/10"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </>
        }
      />

      <main className="mx-auto max-w-4xl px-3 py-4 sm:px-4">
        {loading && !lastPublishedAt ? (
          <Spinner label="Cargando datos operativos..." />
        ) : (
          <>
            {tab === 'calculator' && <AdminCalculatorView />}
            {tab === 'updater' && <UpdaterView />}
            {tab === 'flyers' && <FlyersView />}
            {tab === 'formatter' && <AccountFormatterView />}
            {tab === 'daily-rates' && <DailyRatesView />}
            {tab === 'settings' && <SettingsView />}
            {tab === 'trading' && <TradingPlaceholderView />}
          </>
        )}
      </main>

      <nav className="fixed right-0 bottom-0 left-0 z-40 border-t border-subtle bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md">
        <div className="mx-auto grid max-w-4xl grid-cols-5 px-1 py-1.5">
          {[
            { id: 'calculator' as const, label: 'Cotizar', icon: Calculator },
            { id: 'updater' as const, label: 'Actualizar', icon: SlidersHorizontal },
            { id: 'flyers' as const, label: 'Publicidad', icon: ImageIcon },
            { id: 'formatter' as const, label: 'Formatear', icon: CreditCard },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectTab(item.id)}
                className={`flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-bold transition ${
                  active ? 'text-accent' : 'text-muted hover:text-primary'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span>{item.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            className={`flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-bold transition ${
              isMoreActive ? 'text-accent' : 'text-muted hover:text-primary'
            }`}
          >
            <MoreHorizontal className="h-5 w-5" />
            <span>Más</span>
          </button>
        </div>
      </nav>

      <Modal open={moreOpen} onClose={() => setMoreOpen(false)} title="Más Módulos" maxWidthClass="max-w-sm">
        <div className="space-y-2">
          {[
            { id: 'daily-rates' as const, label: 'Tasas del Día', desc: 'Resumen por origen y WhatsApp', icon: ListChecks },
            { id: 'settings' as const, label: 'Ajustes y Dólares', desc: 'BCV, TRM, Recargas, P2P y Notas', icon: Settings },
            { id: 'trading' as const, label: 'Trading (F_TRADING)', desc: 'Módulo futuro reservado', icon: CandlestickChart },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  selectTab(item.id);
                  setMoreOpen(false);
                }}
                className="flex min-h-[54px] w-full items-center gap-3 rounded-xl border border-subtle bg-card-elevated/60 px-3.5 py-2.5 text-left transition hover:border-emerald-500/40"
              >
                <Icon className="h-5 w-5 text-accent" />
                <div>
                  <div className="text-sm font-bold text-primary">{item.label}</div>
                  <div className="text-xs text-muted">{item.desc}</div>
                </div>
              </button>
            );
          })}
        </div>
      </Modal>
    </div>
  );
}

function AdminRoot() {
  const [authed, setAuthed] = useState(false);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setChecking(false);
      return;
    }
    adminApi
      .verifySession()
      .then(() => setAuthed(true))
      .catch(() => {
        setStoredToken('');
        setAuthed(false);
      })
      .finally(() => setChecking(false));

    const handleUnauth = () => setAuthed(false);
    window.addEventListener('wcambios:unauthorized', handleUnauth);
    return () => window.removeEventListener('wcambios:unauthorized', handleUnauth);
  }, []);

  if (checking) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-app">
        <Spinner label="Verificando sesión..." />
      </div>
    );
  }

  if (!authed) {
    return <MasterLoginScreen onSuccess={() => setAuthed(true)} />;
  }

  return (
    <AdminDataProvider>
      <AdminShell
        onLogout={() => {
          setStoredToken('');
          setAuthed(false);
        }}
      />
    </AdminDataProvider>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AdminRoot />
      </ToastProvider>
    </ThemeProvider>
  );
}
