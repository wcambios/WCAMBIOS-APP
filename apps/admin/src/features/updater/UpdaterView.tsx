import { CALCULATOR_DESTINATIONS, formatDateTimeCL, type CountryCode } from '@wcambios/domain';
import { Button, useToast } from '@wcambios/ui';
import { Activity, DollarSign, Eraser, History, LockKeyhole, RefreshCw, Send } from 'lucide-react';
import { useState } from 'react';
import { PinModal } from '../../components/PinModal.tsx';
import { useAdminData } from '../../context/AdminDataContext.tsx';
import { adminApi } from '../../services/adminApi.ts';
import { BinanceHistoryModal } from './BinanceHistoryModal.tsx';
import { CountryMatrixModal } from './CountryMatrixModal.tsx';
import { UnstableModeModal } from './UnstableModeModal.tsx';
import { UsdtPricesModal } from './UsdtPricesModal.tsx';

type PinAction = 'sync' | 'publish' | 'clearManual' | null;

export function UpdaterView() {
  const { countries, routes, lastPublishedAt, unstable, refreshState, setCountries, setRoutes } = useAdminData();
  const { showToast } = useToast();

  const [selectedOrigin, setSelectedOrigin] = useState<CountryCode | null>(null);
  const [usdtOpen, setUsdtOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [unstableOpen, setUnstableOpen] = useState(false);
  const [pinAction, setPinAction] = useState<PinAction>(null);
  const [pinBusy, setPinBusy] = useState(false);

  const handlePinConfirm = async (pin: string) => {
    if (!pinAction) return;
    setPinBusy(true);
    try {
      if (pinAction === 'sync') {
        const res = await adminApi.syncBinance(pin);
        setCountries(res.countries);
        setRoutes(res.routes);
        showToast('Binance P2P sincronizado y borrador recalculado', 'success');
      } else if (pinAction === 'publish') {
        const res = await adminApi.publishAll(pin);
        setRoutes(res.routes);
        await refreshState();
        showToast('Todas las tasas enviadas a Producción y Calculadora', 'success');
      } else if (pinAction === 'clearManual') {
        const res = await adminApi.clearManualRates(pin);
        setRoutes(res.routes);
        showToast('Tasas manuales limpiadas y recalculadas', 'success');
      }
      setPinAction(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error ejecutando operación', 'error');
    } finally {
      setPinBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-subtle bg-card p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold text-primary">Actualizador de Tasas</h2>
            <p className="text-xs text-muted">
              Última publicación: {lastPublishedAt ? formatDateTimeCL(lastPublishedAt) : 'Sin registro'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setUnstableOpen(true)}
            title="Activa sincronización y publicación automática cada 5-30 min (con PIN)"
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 text-xs font-bold ${
              unstable.active
                ? 'border-amber-500/50 bg-amber-500/15 text-amber-400'
                : 'border-subtle bg-card-elevated text-muted'
            }`}
          >
            <Activity className="h-4 w-4" />
            <span>{unstable.active ? `Inestable ON (${unstable.intervalMinutes}m)` : 'Tasas Inestables'}</span>
            <LockKeyhole className="h-3 w-3 opacity-75" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Button
            variant="secondary"
            onClick={() => setPinAction('sync')}
            title="Consulta Binance P2P para todos los países y recalcula borradores (con PIN)"
            className="text-xs"
          >
            <RefreshCw className="h-4 w-4 text-emerald-400" />
            <span>Sync Binance</span>
            <LockKeyhole className="h-3 w-3 opacity-70" />
          </Button>
          <Button
            variant="secondary"
            onClick={() => setHistoryOpen(true)}
            title="Muestra variación e outliers del último Sync Binance P2P"
            className="text-xs"
          >
            <History className="h-4 w-4 text-sky-400" />
            Historial P2P
          </Button>
          <Button
            variant="secondary"
            onClick={() => setUsdtOpen(true)}
            title="Edita precios Compra/Venta USDT, spread y envío mínimo base"
            className="text-xs"
          >
            <DollarSign className="h-4 w-4 text-amber-400" />
            Precios USDT
          </Button>
          <Button
            variant="secondary"
            onClick={() => setPinAction('clearManual')}
            title="Borra todas las tasas manuales y deja los cálculos automáticos (con PIN)"
            className="text-xs"
          >
            <Eraser className="h-4 w-4 text-rose-400" />
            <span>Limpiar Manual</span>
            <LockKeyhole className="h-3 w-3 opacity-70" />
          </Button>
        </div>

        <Button
          onClick={() => setPinAction('publish')}
          title="Publica borradores a producción en KV para Cliente y Admin (con PIN)"
          className="w-full"
        >
          <Send className="h-4 w-4" />
          <span>Publicar Matriz Completa a Calculadora (Cliente + Admin)</span>
          <LockKeyhole className="h-3.5 w-3.5 opacity-80" />
        </Button>
      </section>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {CALCULATOR_DESTINATIONS.map((code) => {
          const c = countries.find((row) => row.code === code);
          const count = routes.filter((r) => r.origin_code === code && r.dest_code !== 'ES').length;
          return (
            <button
              key={code}
              type="button"
              onClick={() => setSelectedOrigin(code)}
              className="flex flex-col items-start gap-1 rounded-2xl border border-subtle bg-card p-3.5 text-left transition hover:border-emerald-500/50 active:scale-[0.98]"
            >
              <div className="flex w-full items-center justify-between">
                <span className="text-sm font-extrabold text-primary">{c?.name || code}</span>
                <span className="rounded-lg bg-accent-soft px-2 py-0.5 text-[10px] font-bold text-accent">
                  {c?.currency_code}
                </span>
              </div>
              <div className="text-[11px] tabular-nums text-muted">
                USDT Compra: <strong className="text-primary">{c?.usdt_buy_price ?? '-'}</strong>
              </div>
              <div className="text-[11px] text-muted">{count} destinos</div>
            </button>
          );
        })}
      </section>

      <CountryMatrixModal
        originCode={selectedOrigin}
        onClose={() => setSelectedOrigin(null)}
        countries={countries}
        routes={routes}
        onUpdated={(nextRoutes, genPct) => {
          setRoutes(nextRoutes);
          if (selectedOrigin) {
            setCountries(
              countries.map((c) => (c.code === selectedOrigin ? { ...c, general_profit_pct: genPct } : c)),
            );
          }
        }}
      />

      <UsdtPricesModal
        open={usdtOpen}
        onClose={() => setUsdtOpen(false)}
        countries={countries}
        onSaved={(nextCountries, nextRoutes) => {
          setCountries(nextCountries);
          setRoutes(nextRoutes);
        }}
      />

      <BinanceHistoryModal
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        onRequestSync={() => {
          setHistoryOpen(false);
          setPinAction('sync');
        }}
      />

      <UnstableModeModal
        open={unstableOpen}
        onClose={() => setUnstableOpen(false)}
        active={unstable.active}
        intervalMinutes={unstable.intervalMinutes}
        onUpdated={refreshState}
      />

      <PinModal
        open={pinAction !== null}
        onClose={() => setPinAction(null)}
        loading={pinBusy}
        title={
          pinAction === 'sync'
            ? 'Sincronizar Binance P2P'
            : pinAction === 'publish'
              ? 'Publicar Todas las Tasas'
              : 'Limpiar Tasas Manuales'
        }
        onConfirm={handlePinConfirm}
      />
    </div>
  );
}
