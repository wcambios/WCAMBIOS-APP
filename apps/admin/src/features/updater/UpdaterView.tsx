import {
  COUNTRIES,
  UPDATER_ORIGINS,
  evaluateCalculatorSyncState,
  formatDateTimeSecondsCL,
  formatNumberEsCL,
  isSameChileDay,
  type CountryCode,
} from '@wcambios/domain';
import { Button, CountryFlag, ErrorDetailModal, LoadingOverlay, SectionCard, useToast } from '@wcambios/ui';
import { Activity, DollarSign, Eraser, FileSpreadsheet, History, LockKeyhole, RefreshCw, Send, SlidersHorizontal } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { PinModal } from '../../components/PinModal.tsx';
import { useAdminData } from '../../context/AdminDataContext.tsx';
import { adminApi } from '../../services/adminApi.ts';
import type { BinanceDetailSource, PartialCountryInfo } from '../../types/admin.ts';
import { buildSyncErrorState, isPinRejectedError, type SyncErrorState } from '../../utils/syncError.ts';
import { BinanceDetailModal } from './BinanceDetailModal.tsx';
import { BinanceHistoryModal } from './BinanceHistoryModal.tsx';
import { CountryMatrixModal } from './CountryMatrixModal.tsx';
import { PartialSyncResolutionModal } from './PartialSyncResolutionModal.tsx';
import { UnstableModeModal } from './UnstableModeModal.tsx';
import { UsdtPricesModal } from './UsdtPricesModal.tsx';

type PinAction = 'sync' | 'publish' | 'clearManual' | null;

interface UpdaterViewProps {
  openDetailRequest?: BinanceDetailSource | null;
  onConsumeDetailRequest?: () => void;
}

export function UpdaterView({ openDetailRequest = null, onConsumeDetailRequest }: UpdaterViewProps) {
  const {
    countries,
    routes,
    lastP2PSyncAt,
    lastPublishedAt,
    lastFullPublishedAt,
    lastFlyersAt,
    unstable,
    adsBackgroundSyncing,
    refreshState,
    runBackgroundAdsSync,
    setCountries,
    setRoutes,
  } = useAdminData();
  const { showToast } = useToast();

  const [selectedOrigin, setSelectedOrigin] = useState<CountryCode | null>(null);
  const [usdtOpen, setUsdtOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailSource, setDetailSource] = useState<BinanceDetailSource>('manual');
  const [unstableOpen, setUnstableOpen] = useState(false);
  const [pinAction, setPinAction] = useState<PinAction>(null);
  const [pinBusy, setPinBusy] = useState(false);
  const [syncError, setSyncError] = useState<SyncErrorState | null>(null);
  const [historyRefreshVersion, setHistoryRefreshVersion] = useState(0);
  const [detailRefreshVersion, setDetailRefreshVersion] = useState(0);
  const [partialState, setPartialState] = useState<{
    updatedCount: number;
    countries: PartialCountryInfo[];
  } | null>(null);
  const [partialBusy, setPartialBusy] = useState(false);
  // PIN solo en memoria mientras el modal de resolución parcial está abierto (nunca en localStorage)
  const partialPinRef = useRef<string>('');

  useEffect(() => {
    if (!openDetailRequest) return;
    setDetailSource(openDetailRequest);
    setDetailOpen(true);
    onConsumeDetailRequest?.();
  }, [openDetailRequest, onConsumeDetailRequest]);

  const syncDoneToday = isSameChileDay(lastP2PSyncAt);
  const calcSyncState = evaluateCalculatorSyncState({
    routes,
    lastFullPublishedAt,
    lastPublishedAt,
    lastP2PSyncAt,
  });
  const flyersGeneratedToday = isSameChileDay(lastFlyersAt);

  const badgeTone = (okToday: boolean) =>
    okToday
      ? 'border border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
      : 'border border-rose-500/30 bg-rose-500/15 text-rose-700 dark:text-rose-300';

  const handlePinConfirm = async (pin: string) => {
    if (!pinAction) return;
    setPinBusy(true);
    try {
      if (pinAction === 'sync') {
        const res = await adminApi.syncBinance(pin);
        setCountries(res.countries);
        setRoutes(res.routes);
        await refreshState(true);
        setHistoryRefreshVersion((v) => v + 1);
        setDetailRefreshVersion((v) => v + 1);
        const partials = res.syncResult?.partialCountries || [];
        if (partials.length > 0) {
          partialPinRef.current = pin;
          setPartialState({
            updatedCount: res.syncResult.updatedCountries,
            countries: partials,
          });
          showToast(
            `${res.syncResult.updatedCountries} países actualizados; ${partials.length} con muestra incompleta`,
            'info',
          );
        } else {
          showToast('Binance P2P sincronizado y borrador recalculado', 'success');
        }
      } else if (pinAction === 'publish') {
        const res = await adminApi.publishAll(pin);
        setRoutes(res.routes);
        await refreshState(true);
        setPinAction(null);
        showToast(
          'Matriz completa publicada. Actualizando publicidades en segundo plano...',
          'success',
        );
        runBackgroundAdsSync(pin);
        return;
      } else if (pinAction === 'clearManual') {
        const res = await adminApi.clearManualRates(pin);
        setRoutes(res.routes);
        showToast('Tasas manuales limpiadas y recalculadas', 'success');
      }
      setPinAction(null);
    } catch (err) {
      if (pinAction === 'sync' && !isPinRejectedError(err)) {
        setPinAction(null);
        setSyncError(buildSyncErrorState(err, 'Error al Sincronizar Binance P2P'));
      } else {
        const msg = err instanceof Error ? err.message : 'Error ejecutando operación';
        showToast(msg, 'error');
      }
    } finally {
      setPinBusy(false);
    }
  };

  return (
    <div className="space-y-1.5 sm:space-y-2.5">
      <SectionCard
        title="Actualizador de Tasas"
        icon={<SlidersHorizontal className="h-4 w-4 shrink-0 text-accent" />}
        subtitle={
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold tabular-nums">
            <span className={`rounded px-1.5 py-0.5 ${badgeTone(syncDoneToday)}`}>
              Sync Binance: {lastP2PSyncAt ? formatDateTimeSecondsCL(lastP2PSyncAt) : 'Sin registro'}
            </span>
            <span className={`rounded px-1.5 py-0.5 ${badgeTone(calcSyncState.calcSyncedToday)}`}>
              Sync calculadora:{' '}
              {calcSyncState.effectiveCalcSyncAt > 0
                ? formatDateTimeSecondsCL(calcSyncState.effectiveCalcSyncAt)
                : 'Sin registro'}
            </span>
            <span className={`rounded px-1.5 py-0.5 ${badgeTone(flyersGeneratedToday)}`}>
              Sync Flyers: {lastFlyersAt > 0 ? formatDateTimeSecondsCL(lastFlyersAt) : 'Sin registro'}
            </span>
            {adsBackgroundSyncing && (
              <span className="inline-flex items-center gap-1 rounded border border-accent-subtle bg-accent-soft px-1.5 py-0.5 text-accent">
                <RefreshCw className="h-3 w-3 animate-spin" />
                Actualizando publicidades en segundo plano...
              </span>
            )}
          </div>
        }
        actions={
          <div className="flex flex-wrap items-center justify-end gap-1.5">
            <Button
              variant={syncDoneToday ? 'secondary' : 'danger'}
              onClick={() => setPinAction('sync')}
              title="Consulta Binance P2P para todos los países y recalcula borradores (con PIN)"
              className={`text-xs ${
                !syncDoneToday ? 'btn-tone-danger btn-fx-conic btn-fx-shimmer btn-fx-combo-shimmer-breathe' : ''
              }`}
            >
              <RefreshCw className={`h-4 w-4 ${syncDoneToday ? 'text-accent' : 'text-white'}`} />
              <span>Sync Binance</span>
              <LockKeyhole className="h-3 w-3 opacity-70" />
            </Button>
            <Button
              variant={unstable.active ? 'success' : 'secondary'}
              onClick={() => setUnstableOpen(true)}
              title="Activa sincronización y publicación automática cada 5-30 min (con PIN)"
              className={`text-xs ${
                unstable.active ? 'btn-tone-success btn-fx-conic btn-fx-shimmer btn-fx-combo-shimmer-breathe' : 'text-muted'
              }`}
            >
              <Activity className="h-4 w-4" />
              <span>{unstable.active ? `Inestable ON (${unstable.intervalMinutes}m)` : 'Tasas Inestables'}</span>
              <LockKeyhole className="h-3 w-3 opacity-75" />
            </Button>
          </div>
        }
        footer={
          <Button
            variant={calcSyncState.calcSyncedToday ? 'primary' : 'danger'}
            onClick={() => setPinAction('publish')}
            title="Publica borradores a producción en KV para Cliente y Admin (con PIN)"
            className={`w-full ${
              !calcSyncState.calcSyncedToday
                ? 'btn-tone-danger btn-fx-conic btn-fx-shimmer btn-fx-combo-shimmer-breathe'
                : ''
            }`}
          >
            <Send className="h-4 w-4" />
            <span>Publicar Matriz Completa a Calculadora</span>
            <LockKeyhole className="h-3.5 w-3.5 opacity-80" />
          </Button>
        }
      >
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 sm:gap-2">
          <Button
            variant="secondary"
            onClick={() => {
              setDetailSource('manual');
              setDetailOpen(true);
            }}
            title="Muestra las últimas 10 compras y 10 ventas capturadas (estilo BD BINANCE)"
            className="text-xs"
          >
            <FileSpreadsheet className="h-4 w-4 text-accent" />
            Detalle Binance
          </Button>
          <Button
            variant="secondary"
            onClick={() => setHistoryOpen(true)}
            title="Muestra variación e outliers de los lotes Binance P2P"
            className="text-xs"
          >
            <History className="h-4 w-4 text-sky-500" />
            Historial P2P
          </Button>
          <Button
            variant="secondary"
            onClick={() => setUsdtOpen(true)}
            title="Edita envío mínimo, spread y precios Compra/Venta USDT"
            className="text-xs"
          >
            <DollarSign className="h-4 w-4 text-amber-500" />
            Precios USDT
          </Button>
          <Button
            variant="secondary"
            onClick={() => setPinAction('clearManual')}
            title="Borra todas las tasas manuales y deja los cálculos automáticos (con PIN)"
            className="text-xs"
          >
            <Eraser className="h-4 w-4 text-rose-500" />
            <span>Limpiar Manual</span>
            <LockKeyhole className="h-3 w-3 opacity-70" />
          </Button>
        </div>
      </SectionCard>

      <section className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 sm:gap-2.5">
        {UPDATER_ORIGINS.map((code) => {
          const c = countries.find((row) => row.code === code);
          const originRoutes = routes.filter((r) => r.origin_code === code && r.dest_code !== 'ES');
          const manualCount = originRoutes.filter((r) => r.manual_rate !== null && r.manual_rate > 0).length;
          const pendingCount = originRoutes.filter(
            (r) => r.draft_rate !== null && r.published_rate !== null && Math.abs(r.draft_rate - r.published_rate) > 1e-8,
          ).length;
          const countrySyncAt = calcSyncState.individualCountrySyncAt[code] || 0;

          return (
            <button
              key={code}
              type="button"
              onClick={() => setSelectedOrigin(code)}
              className="group flex flex-col overflow-hidden rounded-lg surface-card interactive-card p-0 text-left active:scale-[0.98]"
            >
              <div className="surface-card-header flex w-full items-center justify-between gap-1 px-2 py-1 transition-colors group-hover:bg-accent-soft sm:px-3 sm:py-1.5">
                <span className="inline-flex min-w-0 items-center gap-1.5 truncate text-sm font-extrabold text-primary">
                  <CountryFlag code={code} />
                  <span className="truncate">{c?.name || code}</span>
                </span>
                <span className="shrink-0 rounded border border-accent-subtle bg-accent-soft px-2 py-0.5 text-[10px] font-bold text-accent">
                  {c?.currency_code}
                </span>
              </div>
              <div className="flex w-full flex-col gap-0.5 p-[5px] leading-tight sm:p-2.5">
                <div className="text-[11px] tabular-nums text-muted">
                  USDT Compra:{' '}
                  <strong className="text-emerald-600 dark:text-emerald-400">
                    {c?.usdt_buy_price ? formatNumberEsCL(c.usdt_buy_price, 2, 4) : '-'}
                  </strong>
                </div>
                <div className="text-[11px] tabular-nums text-muted">
                  USDT Venta:{' '}
                  <strong className="text-rose-600 dark:text-rose-400">
                    {c?.usdt_sell_price ? formatNumberEsCL(c.usdt_sell_price, 2, 4) : '-'}
                  </strong>
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px]">
                  <span className="text-muted">{originRoutes.length} destinos</span>
                  {c?.general_profit_pct !== null && c?.general_profit_pct !== undefined && (
                    <span className="rounded border border-subtle bg-card-elevated px-1.5 py-0.5 font-bold text-primary">
                      {formatNumberEsCL(c.general_profit_pct * 100, 1, 2)}%
                    </span>
                  )}
                  {manualCount > 0 && (
                    <span className="rounded border selected-subtle px-1.5 py-0.5 font-bold">
                      {manualCount} manuales
                    </span>
                  )}
                  {pendingCount > 0 && (
                    <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-bold text-amber-600 dark:text-amber-400">
                      {pendingCount} pendientes
                    </span>
                  )}
                  {countrySyncAt > 0 && (
                    <span className={`rounded px-1.5 py-0.5 font-bold tabular-nums ${badgeTone(true)}`}>
                      Sync calc: {formatDateTimeSecondsCL(countrySyncAt)}
                    </span>
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </section>

      <CountryMatrixModal
        originCode={selectedOrigin}
        onClose={() => setSelectedOrigin(null)}
        countries={countries}
        routes={routes}
        onUpdated={(nextRoutes, genPct, published) => {
          setRoutes(nextRoutes);
          if (selectedOrigin) {
            setCountries(
              countries.map((c) => (c.code === selectedOrigin ? { ...c, general_profit_pct: genPct } : c)),
            );
          }
          if (published) {
            void refreshState(true);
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
        refreshVersion={historyRefreshVersion}
      />

      <BinanceDetailModal
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        initialSource={detailSource}
        refreshVersion={detailRefreshVersion}
      />

      <PartialSyncResolutionModal
        open={partialState !== null}
        onClose={() => {
          partialPinRef.current = '';
          setPartialState(null);
        }}
        updatedCount={partialState?.updatedCount ?? 0}
        partialCountries={partialState?.countries ?? []}
        loading={partialBusy}
        onResolve={async (decisions) => {
          const pin = partialPinRef.current;
          if (!pin) {
            setPartialState(null);
            return;
          }
          setPartialBusy(true);
          try {
            const res = await adminApi.resolvePartialSync(pin, decisions);
            setCountries(res.countries);
            setRoutes(res.routes);
            await refreshState(true);
            setHistoryRefreshVersion((v) => v + 1);
            setDetailRefreshVersion((v) => v + 1);
            partialPinRef.current = '';
            setPartialState(null);
            showToast(
              res.appliedCountries > 0
                ? `${res.appliedCountries} país${res.appliedCountries === 1 ? '' : 'es'} parcial${res.appliedCountries === 1 ? '' : 'es'} aplicado${res.appliedCountries === 1 ? '' : 's'}`
                : 'Se conservaron los valores anteriores en los países incompletos',
              'success',
            );
          } catch (err) {
            showToast(err instanceof Error ? err.message : 'Error aplicando decisiones', 'error');
          } finally {
            setPartialBusy(false);
          }
        }}
      />

      <UnstableModeModal
        open={unstableOpen}
        onClose={() => setUnstableOpen(false)}
        unstable={unstable}
        onUpdated={refreshState}
      />

      <PinModal
        open={pinAction !== null}
        onClose={() => {
          if (!pinBusy) setPinAction(null);
        }}
        loading={pinBusy}
        loadingLabel={
          pinAction === 'sync'
            ? 'Conectando con Binance P2P y recalculando tasas...'
            : pinAction === 'publish'
              ? 'Publicando matriz completa a Calculadora...'
              : 'Limpiando tasas manuales...'
        }
        icon={
          pinAction === 'sync' ? (
            <RefreshCw className="h-4 w-4 shrink-0 text-accent" />
          ) : pinAction === 'publish' ? (
            <Send className="h-4 w-4 shrink-0 text-accent" />
          ) : (
            <Eraser className="h-4 w-4 shrink-0 text-rose-500" />
          )
        }
        title={
          pinAction === 'sync'
            ? 'Sincronizar Binance P2P'
            : pinAction === 'publish'
              ? 'Publicar Todas las Tasas'
              : 'Limpiar Tasas Manuales'
        }
        onConfirm={handlePinConfirm}
      />

      <ErrorDetailModal
        open={syncError !== null}
        onClose={() => setSyncError(null)}
        title={syncError?.title || 'Error de Sincronización'}
        message={syncError?.message || ''}
        status={syncError?.status}
        code={syncError?.code}
        timestamp={syncError?.timestamp}
        items={syncError?.items}
        rawText={syncError?.rawText}
        retryLabel="Reintentar Sync"
        onRetry={() => {
          setSyncError(null);
          setPinAction('sync');
        }}
      />

      <LoadingOverlay
        open={pinBusy && pinAction === null}
        label="Ejecutando operación y actualizando tasas..."
      />
    </div>
  );
}
