import {
  calculateMobileRechargeCLP,
  formatNumberEsCL,
  formatNumberInputEsCL,
  formatValueForEsCLInput,
  parseEsCLNumber,
  type CarrierType,
  type MobileRechargePlan,
} from '@wcambios/domain';
import { Button, Input, SectionCard } from '@wcambios/ui';
import { ArrowDown, ArrowUp, Plus, Save, Smartphone, Trash2 } from 'lucide-react';
import { useState } from 'react';

const CARRIERS: CarrierType[] = ['MOVISTAR', 'DIGITEL', 'MOVILNET'];

interface RechargesSettingsCardProps {
  plans: MobileRechargePlan[];
  clVeRate: number;
  busy: boolean;
  onChangePlans: (next: MobileRechargePlan[]) => void;
  onSave: () => Promise<void>;
}

export function RechargesSettingsCard({
  plans,
  clVeRate,
  busy,
  onChangePlans,
  onSave,
}: RechargesSettingsCardProps) {
  const [activeCarrier, setActiveCarrier] = useState<CarrierType>('MOVISTAR');

  const carrierPlans = plans
    .map((plan, globalIdx) => ({ plan, globalIdx }))
    .filter((item) => item.plan.carrier === activeCarrier)
    .sort((a, b) => a.plan.sortOrder - b.plan.sortOrder);

  const flyerCount = carrierPlans.filter((item) => item.plan.showInFlyer).length;

  const updateAt = (globalIdx: number, patch: Partial<MobileRechargePlan>) => {
    onChangePlans(plans.map((p, idx) => (idx === globalIdx ? { ...p, ...patch } : p)));
  };

  const handleAdd = () => {
    const nextOrder = carrierPlans.length > 0 ? Math.max(...carrierPlans.map((c) => c.plan.sortOrder)) + 1 : 1;
    onChangePlans([
      ...plans,
      {
        carrier: activeCarrier,
        amountBs: 100,
        fixedMarkupClp: 400,
        roundStepClp: 100,
        showInFlyer: flyerCount < 5,
        sortOrder: nextOrder,
      },
    ]);
  };

  const handleDelete = (globalIdx: number) => {
    onChangePlans(plans.filter((_, idx) => idx !== globalIdx));
  };

  const handleMove = (posInCarrier: number, delta: -1 | 1) => {
    const targetPos = posInCarrier + delta;
    if (targetPos < 0 || targetPos >= carrierPlans.length) return;
    const a = carrierPlans[posInCarrier];
    const b = carrierPlans[targetPos];
    onChangePlans(
      plans.map((p, idx) => {
        if (idx === a.globalIdx) return { ...p, sortOrder: b.plan.sortOrder };
        if (idx === b.globalIdx) return { ...p, sortOrder: a.plan.sortOrder };
        return p;
      }),
    );
  };

  return (
    <SectionCard
      title="Recargas Móviles Venezuela"
      icon={<Smartphone className="h-4 w-4 shrink-0 text-accent" />}
      subtitle={
        <span className="tabular-nums">
          Calculado con tasa CL→VE actual: <strong className="text-accent">{formatNumberEsCL(clVeRate, 2, 4)}</strong>
        </span>
      }
      actions={
        <>
          <Button variant="secondary" onClick={handleAdd} className="text-xs">
            <Plus className="h-4 w-4" /> Plan
          </Button>
          <Button onClick={() => void onSave()} disabled={busy} className="text-xs">
            <Save className="h-4 w-4" /> Guardar Recargas
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-subtle bg-input p-1">
        {CARRIERS.map((carrier) => {
          const countInFlyer = plans.filter((p) => p.carrier === carrier && p.showInFlyer).length;
          const active = activeCarrier === carrier;
          return (
            <button
              key={carrier}
              type="button"
              onClick={() => setActiveCarrier(carrier)}
              className={`min-h-[38px] cursor-pointer rounded-lg border px-2 text-xs font-bold transition ${
                active ? 'selected-subtle shadow-btn' : 'border-transparent text-muted hover:bg-card hover:text-primary'
              }`}
            >
              {carrier} ({countInFlyer}/5)
            </button>
          );
        })}
      </div>

      <div className="max-h-80 space-y-2.5 overflow-y-auto pr-1">
        {carrierPlans.map(({ plan, globalIdx }, pos) => {
          const clp = calculateMobileRechargeCLP(plan.amountBs, clVeRate, plan.fixedMarkupClp, plan.roundStepClp);
          return (
            <div
              key={`${plan.carrier}-${globalIdx}`}
              className="overflow-hidden rounded-xl surface-subcard text-xs"
            >
              <div className="surface-subcard-header flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={pos === 0}
                    onClick={() => handleMove(pos, -1)}
                    aria-label="Subir"
                    className="cursor-pointer rounded-lg border border-control bg-button-secondary p-1 text-muted shadow-btn transition hover:border-accent-subtle hover:bg-accent-soft hover:text-accent disabled:cursor-not-allowed disabled:opacity-30"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={pos === carrierPlans.length - 1}
                    onClick={() => handleMove(pos, 1)}
                    aria-label="Bajar"
                    className="cursor-pointer rounded-lg border border-control bg-button-secondary p-1 text-muted shadow-btn transition hover:border-accent-subtle hover:bg-accent-soft hover:text-accent disabled:cursor-not-allowed disabled:opacity-30"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <span className="font-extrabold text-primary">{plan.carrier}</span>
                </div>

                <div className="flex items-center gap-2 tabular-nums">
                  <span className="text-[11px] text-muted">Base: {formatNumberEsCL(clp.baseClp, 0, 0)}</span>
                  <span className="font-extrabold text-accent">{formatNumberEsCL(clp.finalClp, 0, 0)} CLP</span>
                  <span className="rounded border border-subtle bg-card px-1.5 py-0.5 text-[10px] font-bold text-muted">
                    +{formatNumberEsCL(clp.profitPct * 100, 1, 1)}%
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDelete(globalIdx)}
                    aria-label="Eliminar plan"
                    className="cursor-pointer rounded-lg p-1 text-rose-500 transition hover:bg-rose-500/15"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-[1fr_1fr_1fr_auto] items-end gap-2 p-[5px] sm:p-2.5">
                <label className="text-[10px] text-muted">
                  Bs
                  <Input
                    type="text"
                    inputMode="numeric"
                    value={formatValueForEsCLInput(plan.amountBs, 0)}
                    onChange={(e) => {
                      const val = parseEsCLNumber(formatNumberInputEsCL(e.target.value, 0)) ?? 0;
                      updateAt(globalIdx, { amountBs: val });
                    }}
                    className="mt-0.5 text-xs sm:text-xs"
                  />
                </label>
                <label className="text-[10px] text-muted">
                  Markup CLP
                  <Input
                    type="text"
                    inputMode="numeric"
                    value={formatValueForEsCLInput(plan.fixedMarkupClp, 0)}
                    onChange={(e) => {
                      const val = parseEsCLNumber(formatNumberInputEsCL(e.target.value, 0)) ?? 0;
                      updateAt(globalIdx, { fixedMarkupClp: val });
                    }}
                    className="mt-0.5 text-xs sm:text-xs"
                  />
                </label>
                <label className="text-[10px] text-muted">
                  Paso CLP
                  <Input
                    type="text"
                    inputMode="numeric"
                    value={formatValueForEsCLInput(plan.roundStepClp, 0)}
                    onChange={(e) => {
                      const val = Math.max(1, parseEsCLNumber(formatNumberInputEsCL(e.target.value, 0)) ?? 100);
                      updateAt(globalIdx, { roundStepClp: val });
                    }}
                    className="mt-0.5 text-xs sm:text-xs"
                  />
                </label>
                <label className="inline-flex min-h-[38px] cursor-pointer items-center gap-1 px-1 text-[11px] font-semibold text-muted hover:text-primary">
                  <input
                    type="checkbox"
                    checked={plan.showInFlyer}
                    onChange={(e) => updateAt(globalIdx, { showInFlyer: e.target.checked })}
                  />
                  <span>Flyer</span>
                </label>
              </div>
            </div>
          );
        })}
        {carrierPlans.length === 0 && (
          <p className="py-4 text-center text-xs text-muted">Sin planes configurados para {activeCarrier}</p>
        )}
      </div>
    </SectionCard>
  );
}
