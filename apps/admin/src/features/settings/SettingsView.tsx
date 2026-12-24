import { COUNTRIES, formatDateTimeCL, type CountryCode } from '@wcambios/domain';
import {
  Button,
  CountryFlag,
  ErrorDetailModal,
  LoadingOverlay,
  SectionCard,
  Spinner,
  SubCard,
  Textarea,
  useToast,
  type ErrorDetailItem,
} from '@wcambios/ui';
import { FileText } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useAdminData } from '../../context/AdminDataContext.tsx';
import { adminApi, type DollarRefreshWarning } from '../../services/adminApi.ts';
import type { ReferenceDollarRow, SettingsPayload } from '../../types/admin.ts';
import type { SyncErrorState } from '../../utils/syncError.ts';
import { P2PFiltersCard } from './P2PFiltersCard.tsx';
import { RechargesSettingsCard } from './RechargesSettingsCard.tsx';
import { ReferenceDollarsCard } from './ReferenceDollarsCard.tsx';

export type SettingsSection = 'dollars' | 'recharges' | 'flyers' | 'p2p';

export function SettingsView({ section }: { section: SettingsSection }) {
  const { routes, refreshState, setCountries, setRoutes } = useAdminData();
  const { showToast } = useToast();

  const [data, setData] = useState<SettingsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [dollarSyncError, setDollarSyncError] = useState<SyncErrorState | null>(null);

  const clVeRate = useMemo(() => {
    const r = routes.find((item) => item.id === 'CL_VE');
    return r?.published_rate ?? r?.draft_rate ?? 0.948;
  }, [routes]);

  useEffect(() => {
    adminApi
      .getSettings()
      .then(setData)
      .catch(() => showToast('Error cargando ajustes', 'error'))
      .finally(() => setLoading(false));
  }, [showToast]);

  const showRefreshWarnings = (warnings?: DollarRefreshWarning[]) => {
    if (!warnings || warnings.length === 0) return false;
    const timestamp = formatDateTimeCL(Date.now());
    const items: ErrorDetailItem[] = warnings.map((w) => ({
      label: w.source,
      badge: w.status ? `HTTP ${w.status}` : 'FALLBACK',
      detail: `${w.detail} → Se aplicó: ${w.fallbackApplied}`,
    }));
    const hasBinanceWarn = warnings.some((w) => w.source.includes('Binance'));
    const hasBcvWarn = warnings.some((w) => w.source.includes('BCV'));
    const title =
      hasBinanceWarn && hasBcvWarn
        ? 'Advertencia al Actualizar Dólares VE'
        : hasBcvWarn
          ? 'Advertencia en BCV Web (Dólar / Euro)'
          : 'Advertencia en Binance P2P (Dólar Paralelo)';
    const message =
      hasBinanceWarn && hasBcvWarn
        ? 'Fallaron fuentes primarias (Binance P2P y BCV Web); se aplicaron respaldos automáticos para no detener la operación.'
        : hasBcvWarn
          ? 'No se pudo obtener el Dólar/Euro desde bcv.org.ve; se aplicó respaldo automático desde APIs JSON.'
          : 'No se pudo obtener el Dólar Paralelo desde Binance P2P; se aplicó respaldo automático para no detener la operación.';
    const rawText = [
      '[Advertencia al Actualizar Dólares de Referencia]',
      `Fecha/Hora (Chile): ${timestamp}`,
      `Mensaje: ${message}`,
      '',
      'Detalle:',
      ...items.map((i) => `- ${i.label} [${i.badge}]: ${i.detail}`),
    ].join('\n');
    setDollarSyncError({
      title,
      message,
      status: warnings[0]?.status,
      timestamp,
      items,
      rawText,
    });
    return true;
  };

  const handleRefreshDollars = async () => {
    setBusy(true);
    try {
      const res = await adminApi.refreshDollars();
      setData((prev) => (prev ? { ...prev, referenceDollars: res.referenceDollars } : prev));
      await refreshState();
      if (showRefreshWarnings(res.warnings)) {
        showToast('Una o más fuentes primarias fallaron; se aplicó respaldo automático', 'error');
      } else {
        showToast('Dólares de referencia actualizados desde APIs', 'success');
      }
    } catch {
      showToast('Error consultando APIs de dólar', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveDollarRow = async (row: ReferenceDollarRow) => {
    setBusy(true);
    try {
      const res = await adminApi.updateDollar({
        countryCode: row.country_code,
        parallelRate: Number(row.parallel_rate),
        officialRate: Number(row.official_rate),
        euroRate: row.country_code === 'VE' ? Number(row.euro_rate ?? 0) : undefined,
        manualOverride: row.manual_override === 1,
      });
      setData((prev) => (prev ? { ...prev, referenceDollars: res.referenceDollars } : prev));
      await refreshState();
      showToast(`Dólar ${COUNTRIES[row.country_code]?.name || row.country_code} actualizado`, 'success');
    } catch {
      showToast('Error actualizando dólar', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRestoreDollarApi = async (row: ReferenceDollarRow) => {
    setBusy(true);
    try {
      await adminApi.updateDollar({
        countryCode: row.country_code,
        parallelRate: Number(row.parallel_rate),
        officialRate: Number(row.official_rate),
        euroRate: row.country_code === 'VE' ? Number(row.euro_rate ?? 0) : undefined,
        manualOverride: false,
      });
      const res = await adminApi.refreshDollars();
      setData((prev) => (prev ? { ...prev, referenceDollars: res.referenceDollars } : prev));
      await refreshState();
      if (showRefreshWarnings(res.warnings)) {
        showToast(`API restaurada con respaldo para ${COUNTRIES[row.country_code]?.name || row.country_code}`, 'error');
      } else {
        showToast(`API restaurada para ${COUNTRIES[row.country_code]?.name || row.country_code}`, 'success');
      }
    } catch {
      showToast('Error restaurando feed automático', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveRecharges = async () => {
    if (!data) return;
    setBusy(true);
    try {
      const res = await adminApi.updateRecharges(data.mobileRecharges);
      setData((prev) => (prev ? { ...prev, mobileRecharges: res.mobileRecharges } : prev));
      await refreshState(true);
      showToast('Planes de recarga móvil guardados', 'success');
    } catch {
      showToast('Error guardando recargas', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveNotes = async (originCode: CountryCode) => {
    if (!data) return;
    const n = data.flyerNotes[originCode];
    if (!n) return;
    setBusy(true);
    try {
      await adminApi.updateFlyerNotes(originCode, n.noteBox1, n.noteBox2);
      await refreshState(true);
      showToast(`Notas de flyer ${COUNTRIES[originCode]?.name || originCode} actualizadas`, 'success');
    } catch {
      showToast('Error guardando notas', 'error');
    } finally {
      setBusy(false);
    }
  };

  if (loading || !data) return <Spinner label="Cargando configuración..." />;

  return (
    <div className="flex h-[calc(100dvh-55px-env(safe-area-inset-top)-env(safe-area-inset-bottom))] flex-col sm:h-[calc(100dvh-73px)]">
      {section === 'dollars' && (
        <ReferenceDollarsCard
          referenceDollars={data.referenceDollars}
          busy={busy}
          onChangeRow={(code, patch) =>
            setData((prev) =>
              prev
                ? {
                    ...prev,
                    referenceDollars: prev.referenceDollars.map((r) =>
                      r.country_code === code ? { ...r, ...patch } : r,
                    ),
                  }
                : prev,
            )
          }
          onSaveRow={handleSaveDollarRow}
          onRestoreApi={handleRestoreDollarApi}
          onRefreshAll={handleRefreshDollars}
        />
      )}

      {section === 'recharges' && (
        <RechargesSettingsCard
          plans={data.mobileRecharges}
          clVeRate={clVeRate}
          busy={busy}
          onChangePlans={(mobileRecharges) => setData((prev) => (prev ? { ...prev, mobileRecharges } : prev))}
          onSave={handleSaveRecharges}
        />
      )}

      {section === 'flyers' && (
        <SectionCard
          title="Notas de Flyers (Mínimos y Fórmulas)"
          icon={<FileText className="h-4 w-4 shrink-0 text-accent" />}
          subtitle="Textos informativos renderizados en las cajas inferior y superior de los flyers."
          scrollableBody
        >
          <div className="grid gap-1.5 sm:grid-cols-2 sm:gap-2.5">
            {(['CL', 'VE', 'CO', 'PE'] as CountryCode[]).map((code) => {
              const notes = data.flyerNotes[code] || { noteBox1: '', noteBox2: '' };
              return (
                <SubCard
                  key={code}
                  bodyClassName="space-y-1 p-[5px] sm:p-2"
                  headerLeft={
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-primary">
                      <CountryFlag code={code} />
                      <span>{COUNTRIES[code].name}</span>
                    </span>
                  }
                  footer={
                    <Button variant="secondary" onClick={() => void handleSaveNotes(code)} className="w-full text-xs">
                      Guardar Notas {COUNTRIES[code].name}
                    </Button>
                  }
                >
                  <label className="block text-[11px] leading-tight font-semibold text-muted">
                    Nota Caja 1 (superior)
                    <Textarea
                      rows={3}
                      value={notes.noteBox1}
                      onChange={(e) =>
                        setData((prev) =>
                          prev
                            ? { ...prev, flyerNotes: { ...prev.flyerNotes, [code]: { ...notes, noteBox1: e.target.value } } }
                            : prev,
                        )
                      }
                      className="mt-0.5 rounded p-1.5 text-xs leading-snug sm:p-2"
                    />
                  </label>
                  <label className="block text-[11px] leading-tight font-semibold text-muted">
                    Nota Caja 2 (inferior)
                    <Textarea
                      rows={3}
                      value={notes.noteBox2}
                      onChange={(e) =>
                        setData((prev) =>
                          prev
                            ? { ...prev, flyerNotes: { ...prev.flyerNotes, [code]: { ...notes, noteBox2: e.target.value } } }
                            : prev,
                        )
                      }
                      className="mt-0.5 rounded p-1.5 text-xs leading-snug sm:p-2"
                    />
                  </label>
                </SubCard>
              );
            })}
          </div>
        </SectionCard>
      )}

      {section === 'p2p' && (
        <P2PFiltersCard
          countries={data.countries}
          onSaved={(nextCountries, nextRoutes) => {
            setData((prev) => (prev ? { ...prev, countries: nextCountries } : prev));
            setCountries(nextCountries);
            setRoutes(nextRoutes);
          }}
        />
      )}

      <ErrorDetailModal
        open={dollarSyncError !== null}
        onClose={() => setDollarSyncError(null)}
        title={dollarSyncError?.title || 'Error en Dólares de Referencia'}
        message={dollarSyncError?.message || ''}
        status={dollarSyncError?.status}
        timestamp={dollarSyncError?.timestamp}
        items={dollarSyncError?.items}
        rawText={dollarSyncError?.rawText}
        retryLabel="Reintentar"
        onRetry={() => {
          setDollarSyncError(null);
          void handleRefreshDollars();
        }}
      />
      <LoadingOverlay
        open={busy}
        label="Actualizando configuración en el servidor..."
      />
    </div>
  );
}
