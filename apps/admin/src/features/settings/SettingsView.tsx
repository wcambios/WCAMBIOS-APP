import { COUNTRIES, type CountryCode } from '@wcambios/domain';
import { Button, CountryFlag, SectionCard, Spinner, useToast } from '@wcambios/ui';
import { FileText } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useAdminData } from '../../context/AdminDataContext.tsx';
import { adminApi } from '../../services/adminApi.ts';
import type { ReferenceDollarRow, SettingsPayload } from '../../types/admin.ts';
import { P2PFiltersCard } from './P2PFiltersCard.tsx';
import { RechargesSettingsCard } from './RechargesSettingsCard.tsx';
import { ReferenceDollarsCard } from './ReferenceDollarsCard.tsx';

export function SettingsView() {
  const { routes, refreshState, setCountries, setRoutes } = useAdminData();
  const { showToast } = useToast();

  const [data, setData] = useState<SettingsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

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

  const handleRefreshDollars = async () => {
    setBusy(true);
    try {
      const res = await adminApi.refreshDollars();
      setData((prev) => (prev ? { ...prev, referenceDollars: res.referenceDollars } : prev));
      await refreshState();
      showToast('Dólares de referencia actualizados desde APIs', 'success');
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
      showToast(`API restaurada para ${COUNTRIES[row.country_code]?.name || row.country_code}`, 'success');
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
    try {
      await adminApi.updateFlyerNotes(originCode, n.noteBox1, n.noteBox2);
      showToast(`Notas de flyer ${COUNTRIES[originCode]?.name || originCode} actualizadas`, 'success');
    } catch {
      showToast('Error guardando notas', 'error');
    }
  };

  if (loading || !data) return <Spinner label="Cargando configuración..." />;

  return (
    <div className="space-y-5">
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

      <RechargesSettingsCard
        plans={data.mobileRecharges}
        clVeRate={clVeRate}
        busy={busy}
        onChangePlans={(mobileRecharges) => setData((prev) => (prev ? { ...prev, mobileRecharges } : prev))}
        onSave={handleSaveRecharges}
      />

      <SectionCard
        title="Notas de Flyers (Mínimos y Fórmulas)"
        icon={<FileText className="h-4 w-4 shrink-0 text-accent" />}
        subtitle="Textos informativos renderizados en las cajas inferior y superior de los flyers."
      >
        <div className="grid gap-3 sm:grid-cols-2">
          {(['CL', 'VE', 'CO', 'PE'] as CountryCode[]).map((code) => {
            const notes = data.flyerNotes[code] || { noteBox1: '', noteBox2: '' };
            return (
              <div key={code} className="overflow-hidden rounded-xl surface-subcard">
                <div className="surface-subcard-header flex items-center justify-between px-3 py-2 text-xs font-extrabold text-primary">
                  <span className="inline-flex items-center gap-1.5">
                    <CountryFlag code={code} />
                    <span>{COUNTRIES[code].name}</span>
                  </span>
                </div>
                <div className="space-y-2 p-3">
                  <label className="block text-[11px] font-semibold text-muted">
                    Nota Caja 1 (superior)
                    <textarea
                      rows={3}
                      value={notes.noteBox1}
                      onChange={(e) =>
                        setData((prev) =>
                          prev
                            ? { ...prev, flyerNotes: { ...prev.flyerNotes, [code]: { ...notes, noteBox1: e.target.value } } }
                            : prev,
                        )
                      }
                      className="mt-1 w-full rounded-lg border border-subtle bg-input p-2 text-xs text-primary"
                    />
                  </label>
                  <label className="block text-[11px] font-semibold text-muted">
                    Nota Caja 2 (inferior)
                    <textarea
                      rows={3}
                      value={notes.noteBox2}
                      onChange={(e) =>
                        setData((prev) =>
                          prev
                            ? { ...prev, flyerNotes: { ...prev.flyerNotes, [code]: { ...notes, noteBox2: e.target.value } } }
                            : prev,
                        )
                      }
                      className="mt-1 w-full rounded-lg border border-subtle bg-input p-2 text-xs text-primary"
                    />
                  </label>
                </div>
                <div className="surface-card-footer px-3 py-2">
                  <Button variant="secondary" onClick={() => void handleSaveNotes(code)} className="min-h-[36px] w-full text-xs">
                    Guardar Notas {COUNTRIES[code].name}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </SectionCard>

      <P2PFiltersCard
        countries={data.countries}
        onSaved={(nextCountries, nextRoutes) => {
          setData((prev) => (prev ? { ...prev, countries: nextCountries } : prev));
          setCountries(nextCountries);
          setRoutes(nextRoutes);
        }}
      />
    </div>
  );
}
