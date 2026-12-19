import {
  calculateMobileRechargeCLP,
  formatNumberEsCL,
  type CarrierType,
  type MobileRechargePlan,
} from '@wcambios/domain';
import { Button, Checkbox, IconButton, NumericInput, SectionCard, SubCard } from '@wcambios/ui';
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
      actionsAlign="end"
      className="flex min-h-0 flex-1 flex-col"
      bodyClassName="flex min-h-0 flex-1 flex-col gap-1.5 overflow-hidden p-[5px] sm:gap-2 sm:p-2.5"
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
      <div className="grid shrink-0 grid-cols-3 gap-1.5 rounded-md border border-subtle bg-input p-1">
        {CARRIERS.map((carrier) => {
          const countInFlyer = plans.filter((p) => p.carrier === carrier && p.showInFlyer).length;
          const active = activeCarrier === carrier;
          return (
            <button
              key={carrier}
              type="button"
              onClick={() => setActiveCarrier(carrier)}
              className={`min-h-[36px] cursor-pointer rounded border px-2 text-xs font-bold transition ${
                active ? 'selected-subtle shadow-btn' : 'border-transparent text-muted hover:bg-card hover:text-primary'
              }`}
            >
              {carrier} ({countInFlyer}/5)
            </button>
          );
        })}
      </div>

      <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto overscroll-contain pr-0.5 sm:space-y-2">
        {carrierPlans.map(({ plan, globalIdx }, pos) => {
          const clp = calculateMobileRechargeCLP(plan.amountBs, clVeRate, plan.fixedMarkupClp, plan.roundStepClp);
          return (
            <SubCard
              key={`${plan.carrier}-${globalIdx}`}
              className="text-xs"
              headerClassName="flex-wrap"
              bodyClassName="grid grid-cols-[1fr_1fr_1fr_auto] items-end gap-1.5 p-[5px] sm:p-2"
              headerLeft={
                <div className="flex items-center gap-1.5">
                  <IconButton
                    variant="secondary"
                    size="xs"
                    disabled={pos === 0}
                    onClick={() => handleMove(pos, -1)}
                    aria-label="Subir"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </IconButton>
                  <IconButton
                    variant="secondary"
                    size="xs"
                    disabled={pos === carrierPlans.length - 1}
                    onClick={() => handleMove(pos, 1)}
                    aria-label="Bajar"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </IconButton>
                  <span className="font-extrabold text-primary">{plan.carrier}</span>
                </div>
              }
              headerRight={
                <div className="flex items-center gap-1.5 tabular-nums sm:gap-2">
                  <span className="text-[11px] text-muted">Base: {formatNumberEsCL(clp.baseClp, 0, 0)}</span>
                  <span className="font-extrabold text-accent">{formatNumberEsCL(clp.finalClp, 0, 0)} CLP</span>
                  <span className="rounded border border-subtle bg-card px-1.5 py-0.5 text-[10px] font-bold text-muted">
                    +{formatNumberEsCL(clp.profitPct * 100, 1, 1)}%
                  </span>
                  <IconButton
                    variant="dangerSoft"
                    size="xs"
                    onClick={() => handleDelete(globalIdx)}
                    aria-label="Eliminar plan"
                    className="border-transparent"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </IconButton>
                </div>
              }
            >
              <div className="block text-[10px] leading-tight text-muted">
                <div>Bs</div>
                <div className="mt-0.5">
                  <NumericInput
                    min={0}
                    step={50}
                    decimals={0}
                    ariaLabel={`Bolívares ${plan.carrier} ${pos + 1}`}
                    value={plan.amountBs}
                    onChange={(val) => updateAt(globalIdx, { amountBs: val })}
                  />
                </div>
              </div>
              <div className="block text-[10px] leading-tight text-muted">
                <div>Markup CLP</div>
                <div className="mt-0.5">
                  <NumericInput
                    min={0}
                    step={50}
                    decimals={0}
                    ariaLabel={`Markup CLP ${plan.carrier} ${pos + 1}`}
                    value={plan.fixedMarkupClp}
                    onChange={(val) => updateAt(globalIdx, { fixedMarkupClp: val })}
                  />
                </div>
              </div>
              <div className="block text-[10px] leading-tight text-muted">
                <div>Paso CLP</div>
                <div className="mt-0.5">
                  <NumericInput
                    min={1}
                    step={50}
                    decimals={0}
                    ariaLabel={`Paso CLP ${plan.carrier} ${pos + 1}`}
                    value={plan.roundStepClp}
                    onChange={(val) => updateAt(globalIdx, { roundStepClp: Math.max(1, val) })}
                  />
                </div>
              </div>
              <Checkbox
                label="Flyer"
                checked={plan.showInFlyer}
                onChange={(e) => updateAt(globalIdx, { showInFlyer: e.target.checked })}
                labelClassName="min-h-[36px] gap-1 px-1"
              />
            </SubCard>
          );
        })}
        {carrierPlans.length === 0 && (
          <p className="py-4 text-center text-xs text-muted">Sin planes configurados para {activeCarrier}</p>
        )}
      </div>
    </SectionCard>
  );
}
