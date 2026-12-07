import { calculateMobileRechargeCLP, formatNumberEsCL, type CountryCode } from '@wcambios/domain';
import { Button, Spinner, useToast } from '@wcambios/ui';
import { RefreshCw, Save } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useAdminData } from '../../context/AdminDataContext.tsx';
import { adminApi } from '../../services/adminApi.ts';
import type { ReferenceDollarRow, SettingsPayload } from '../../types/admin.ts';
import { P2PFiltersCard } from './P2PFiltersCard.tsx';

export function SettingsView() {
  const { routes, refreshState } = useAdminData();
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
      showToast('Dólares de referencia actualizados', 'success');
    } catch {
      showToast('Error consultando APIs de dólar', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveDollarRow = async (row: ReferenceDollarRow) => {
    try {
      const res = await adminApi.updateDollar({
        countryCode: row.country_code,
        parallelRate: Number(row.parallel_rate),
        officialRate: Number(row.official_rate),
        manualOverride: row.manual_override === 1,
      });
      setData((prev) => (prev ? { ...prev, referenceDollars: res.referenceDollars } : prev));
      await refreshState();
      showToast(`Dólar ${row.country_code} actualizado`, 'success');
    } catch {
      showToast('Error actualizando dólar', 'error');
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
      showToast(`Notas de flyer ${originCode} actualizadas`, 'success');
    } catch {
      showToast('Error guardando notas', 'error');
    }
  };

  if (loading || !data) return <Spinner label="Cargando configuración..." />;

  return (
    <div className="space-y-5">
      <section className="space-y-3 rounded-2xl border border-subtle bg-card p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-extrabold text-primary">Dólares de Referencia (BCV / Paralelo / TRM)</h2>
          <Button variant="secondary" onClick={() => void handleRefreshDollars()} disabled={busy} className="text-xs">
            <RefreshCw className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`} />
            Actualizar desde APIs
          </Button>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2">
          {data.referenceDollars.map((d, idx) => (
            <div key={d.country_code} className="space-y-2 rounded-xl border border-subtle bg-card-elevated/50 p-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-sm font-extrabold text-primary">{d.country_code}</span>
                <label className="flex items-center gap-1.5 text-[11px] text-muted">
                  <input
                    type="checkbox"
                    checked={d.manual_override === 1}
                    onChange={(e) =>
                      setData((prev) =>
                        prev
                          ? {
                              ...prev,
                              referenceDollars: prev.referenceDollars.map((r, i) =>
                                i === idx ? { ...r, manual_override: e.target.checked ? 1 : 0 } : r,
                              ),
                            }
                          : prev,
                      )
                    }
                  />
                  Manual
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="text-[11px] text-muted">
                  {d.parallel_source}
                  <input
                    type="number"
                    step="any"
                    value={d.parallel_rate}
                    onChange={(e) =>
                      setData((prev) =>
                        prev
                          ? {
                              ...prev,
                              referenceDollars: prev.referenceDollars.map((r, i) =>
                                i === idx ? { ...r, parallel_rate: Number(e.target.value) } : r,
                              ),
                            }
                          : prev,
                      )
                    }
                    className="mt-1 min-h-[36px] w-full rounded-lg border border-subtle bg-input px-2 font-bold tabular-nums text-primary"
                  />
                </label>
                <label className="text-[11px] text-muted">
                  {d.official_source}
                  <input
                    type="number"
                    step="any"
                    value={d.official_rate}
                    onChange={(e) =>
                      setData((prev) =>
                        prev
                          ? {
                              ...prev,
                              referenceDollars: prev.referenceDollars.map((r, i) =>
                                i === idx ? { ...r, official_rate: Number(e.target.value) } : r,
                              ),
                            }
                          : prev,
                      )
                    }
                    className="mt-1 min-h-[36px] w-full rounded-lg border border-subtle bg-input px-2 font-bold tabular-nums text-primary"
                  />
                </label>
              </div>
              <Button variant="secondary" onClick={() => void handleSaveDollarRow(d)} className="min-h-[36px] w-full text-xs">
                <Save className="h-3.5 w-3.5" /> Guardar {d.country_code}
              </Button>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-3 rounded-2xl border border-subtle bg-card p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold text-primary">Recargas Móviles Venezuela</h2>
            <p className="text-xs text-muted tabular-nums">Calculado con tasa CL→VE actual: {clVeRate}</p>
          </div>
          <Button onClick={() => void handleSaveRecharges()} disabled={busy} className="text-xs">
            <Save className="h-4 w-4" /> Guardar Recargas
          </Button>
        </div>

        <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
          {data.mobileRecharges.map((plan, idx) => {
            const clp = calculateMobileRechargeCLP(plan.amountBs, clVeRate, plan.fixedMarkupClp, plan.roundStepClp);
            return (
              <div
                key={`${plan.carrier}-${idx}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-subtle bg-card-elevated/40 px-3 py-2 text-xs"
              >
                <div className="flex items-center gap-2">
                  <span className="w-20 font-extrabold text-primary">{plan.carrier}</span>
                  <input
                    type="number"
                    value={plan.amountBs}
                    onChange={(e) =>
                      setData((prev) =>
                        prev
                          ? {
                              ...prev,
                              mobileRecharges: prev.mobileRecharges.map((p, i) =>
                                i === idx ? { ...p, amountBs: Number(e.target.value) } : p,
                              ),
                            }
                          : prev,
                      )
                    }
                    className="w-24 rounded-lg border border-subtle bg-input px-2 py-1 font-bold tabular-nums text-primary"
                  />
                  <span className="text-muted">Bs</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-bold tabular-nums text-accent">{formatNumberEsCL(clp.finalClp, 0, 0)} CLP</span>
                  <label className="flex items-center gap-1 text-[11px] text-muted">
                    <input
                      type="checkbox"
                      checked={plan.showInFlyer}
                      onChange={(e) =>
                        setData((prev) =>
                          prev
                            ? {
                                ...prev,
                                mobileRecharges: prev.mobileRecharges.map((p, i) =>
                                  i === idx ? { ...p, showInFlyer: e.target.checked } : p,
                                ),
                              }
                            : prev,
                        )
                      }
                    />
                    Flyer
                  </label>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="space-y-3 rounded-2xl border border-subtle bg-card p-4 shadow-sm">
        <h2 className="text-base font-extrabold text-primary">Notas de Flyers (Mínimos y Fórmulas)</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {(['CL', 'VE', 'CO', 'PE'] as CountryCode[]).map((code) => {
            const notes = data.flyerNotes[code] || { noteBox1: '', noteBox2: '' };
            return (
              <div key={code} className="space-y-2 rounded-xl border border-subtle bg-card-elevated/40 p-3">
                <div className="text-xs font-extrabold text-primary">{code}</div>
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
                  className="w-full rounded-lg border border-subtle bg-input p-2 text-xs text-primary"
                />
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
                  className="w-full rounded-lg border border-subtle bg-input p-2 text-xs text-primary"
                />
                <Button variant="secondary" onClick={() => void handleSaveNotes(code)} className="min-h-[36px] w-full text-xs">
                  Guardar Notas {code}
                </Button>
              </div>
            );
          })}
        </div>
      </section>

      <P2PFiltersCard
        countries={data.countries}
        onSaved={(nextCountries) => setData((prev) => (prev ? { ...prev, countries: nextCountries } : prev))}
      />
    </div>
  );
}
