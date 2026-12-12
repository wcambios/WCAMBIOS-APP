import { AppHeader, Button, Modal, Spinner, ThemeProvider, ToastProvider, useToast } from '@wcambios/ui';
import {
  Activity,
  AlertTriangle,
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
import { LogoSyncModal } from './components/LogoSyncModal.tsx';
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

const ACTIVE_TAB_KEY = 'wcambios_admin_active_tab';
const VALID_TABS: AdminTab[] = ['calculator', 'updater', 'flyers', 'formatter', 'daily-rates', 'settings', 'trading'];

function loadSavedTab(): AdminTab {
  try {
    const saved = sessionStorage.getItem(ACTIVE_TAB_KEY) as AdminTab | null;
    if (saved && VALID_TABS.includes(saved)) return saved;
  } catch {
    // ignorar
  }
  return 'calculator';
}

function AdminShell({ onLogout }: { onLogout: () => void }) {
  const { countries, lastPublishedAt, unstable, loading, refreshState } = useAdminData();
  const { showToast } = useToast();
  const [tab, setTab] = useState<AdminTab>(loadSavedTab);
  const [moreOpen, setMoreOpen] = useState(false);
  const [logoSyncOpen, setLogoSyncOpen] = useState(false);
  const [logoBusy, setLogoBusy] = useState(false);
  const [unstableWarnDismissed, setUnstableWarnDismissed] = useState(false);

  const isMoreActive = tab === 'daily-rates' || tab === 'settings' || tab === 'trading';

  const selectTab = (nextTab: AdminTab) => {
    setTab(nextTab);
    try {
      sessionStorage.setItem(ACTIVE_TAB_KEY, nextTab);
    } catch {
      // ignorar
    }
    window.scrollTo({ top: 0 });
  };

  const handleQuickRefresh = async () => {
    try {
      await refreshState();
      showToast('Panel sincronizado', 'success');
    } catch {
      showToast('No se pudo sincronizar el panel', 'error');
    }
  };

  return (
    <div className={`min-h-dvh bg-app pb-[54px] text-primary ${tab === 'updater' ? 'pt-[50px]' : 'pt-1'}`}>
      {tab === 'updater' && (
        <AppHeader
          title="WCAMBIOS Admin"
          onLogoClick={() => setLogoSyncOpen(true)}
          logoSpinning={loading || logoBusy}
          logoTitle="Abrir menú rápido de tasas"
          badge={
            unstable.active ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-500">
                <Activity className="h-3 w-3" /> {unstable.intervalMinutes}m
              </span>
            ) : undefined
          }
          rightSlot={
            <>
              <Button
                variant="secondary"
                onClick={() => void handleQuickRefresh()}
                aria-label="Sincronizar panel"
                title="Recargar estado desde el servidor"
                className="min-w-[38px] px-0 text-xs sm:w-auto sm:px-2.5"
              >
                <RefreshCw className={`h-4 w-4 shrink-0 text-accent ${loading ? 'animate-spin' : ''}`} />
                <span className="hidden leading-none sm:inline">Recargar</span>
              </Button>
              <Button
                variant="secondary"
                onClick={onLogout}
                aria-label="Cerrar sesión"
                title="Cerrar sesión"
                className="min-w-[38px] px-0 text-xs text-rose-500 hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-500 sm:w-auto sm:px-2.5"
              >
                <LogOut className="h-4 w-4 shrink-0" />
                <span className="hidden leading-none sm:inline">Salir</span>
              </Button>
            </>
          }
        />
      )}

      <main className="mx-auto max-w-4xl p-[5px] sm:px-4 sm:py-3">
        {unstable.active && !unstableWarnDismissed && (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-xs">
            <div className="flex items-center gap-2 font-semibold text-amber-600 dark:text-amber-300">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>Modo Tasas Inestables ACTIVO (cada {unstable.intervalMinutes} min).</span>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="secondary" onClick={() => selectTab('updater')} className="min-h-[34px] px-2.5 text-[11px]">
                Gestionar
              </Button>
              <button
                type="button"
                onClick={() => setUnstableWarnDismissed(true)}
                className="text-[11px] font-semibold text-muted hover:text-primary"
              >
                Ocultar
              </button>
            </div>
          </div>
        )}

        {loading && countries.length === 0 ? (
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

      {/* Footer fijo uniforme con el alto de cabecera, sólido opaco sin blur */}
      <nav className="fixed right-0 bottom-0 left-0 z-40 border-t border-subtle bg-card pt-[6px] pb-[calc(2px+env(safe-area-inset-bottom))] shadow-[0_-4px_12px_rgba(0,0,0,0.08)] sm:py-[6px]">
        <div className="mx-auto grid max-w-4xl grid-cols-5 items-center px-1">
          {[
            { id: 'updater' as const, label: 'Actualizar', icon: SlidersHorizontal },
            { id: 'flyers' as const, label: 'Publicidad', icon: ImageIcon },
            { id: 'calculator' as const, label: 'Cotizar', icon: Calculator },
            { id: 'formatter' as const, label: 'Formatear', icon: CreditCard },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectTab(item.id)}
                className={`flex min-h-[38px] flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] leading-tight font-bold transition ${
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
            className={`flex min-h-[38px] flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] leading-tight font-bold transition ${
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
                className="flex min-h-[54px] w-full items-center gap-3 rounded-xl border border-subtle bg-card-elevated/60 px-3.5 py-2.5 text-left transition hover:border-blue-500/40"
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

      <LogoSyncModal open={logoSyncOpen} onClose={() => setLogoSyncOpen(false)} onBusyChange={setLogoBusy} />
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
