import {
  CALCULATOR_ORIGINS,
  calculateRouteMetrics,
  formatNumberEsCL,
  formatValueForEsCLInput,
  getDefaultCalcMode,
  parseEsCLNumber,
  sortRoutesForOrigin,
  type CalcMode,
  type CountryCode,
} from '@wcambios/domain';
import { Button, ConfirmModal, CountryFlag, LoadingOverlay, Modal, NumericInput, useToast } from '@wcambios/ui';
import { ArrowLeftRight, Eraser, Send, SlidersHorizontal } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { PinModal } from '../../components/PinModal.tsx';
import { adminApi } from '../../services/adminApi.ts';
import type { CountryRow, ExchangeRouteRow } from '../../types/admin.ts';

function SaveDraftIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="h-4 w-4 shrink-0">
      <path d="M21,7V19q0,0.82-0.59,1.41T19,21H5q-0.83,0-1.41-0.59T3,19V5Q3,4.17 3.59,3.59T5,3H17l4,4ZM19,7.85L16.15,5H5V19H19V7.85Zm-4.88,9.28Q15,16.25 15,15t-0.88-2.13T12,12T9.88,12.88T9,15t0.88,2.13T12,18t2.13-0.88ZM6,10h9V6H6v4ZM5,7.85V19V5V7.85Z" />
    </svg>
  );
}

function PublishCalcIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="h-4 w-4 shrink-0">
      <path d="M11,20V11.85l-2.6,2.6L7,13l5-5l5,5l-1.4,1.45L13,11.85V20H11ZM4,9V6Q4,5.18 4.59,4.59T6,4H18q0.82,0 1.41,0.59Q20,5.18 20,6V9H18V6H6V9H4Z" />
    </svg>
  );
}

interface CountryMatrixModalProps {
  originCode: CountryCode | null;
  onClose: () => void;
  countries: CountryRow[];
  routes: ExchangeRouteRow[];
  onUpdated: (routes: ExchangeRouteRow[], generalProfitPct: number | null, published?: boolean) => void;
}

interface EditableRoute {
  id: string;
  dest_code: CountryCode;
  individualProfitPctText: string;
  decimals: number;
  calcMode: CalcMode;
  publishedCalcMode: CalcMode;
  manualRateText: string;
  published_rate: number | null;
}

export function CountryMatrixModal({
  originCode,
  onClose,
  countries,
  routes,
  onUpdated,
}: CountryMatrixModalProps) {
  const { showToast } = useToast();
  const [generalProfitText, setGeneralProfitText] = useState('');
  const [rows, setRows] = useState<EditableRoute[]>([]);
  const [saving, setSaving] = useState(false);
  const [togglingRouteId, setTogglingRouteId] = useState<string | null>(null);
  const [pendingModeRow, setPendingModeRow] = useState<EditableRoute | null>(null);
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const skipNextRouteSyncRef = useRef(false);

  const countryMap = useMemo(() => new Map(countries.map((c) => [c.code, c])), [countries]);
  const originCountry = originCode ? countryMap.get(originCode) : undefined;

  useEffect(() => {
    if (!originCode) return;
    if (skipNextRouteSyncRef.current) {
      skipNextRouteSyncRef.current = false;
      return;
    }
    const g = countryMap.get(originCode)?.general_profit_pct;
    setGeneralProfitText(g !== null && g !== undefined ? formatValueForEsCLInput(g * 100, 4) : '');
    const sorted = sortRoutesForOrigin(
      originCode,
      routes.filter((r) => r.origin_code === originCode && r.dest_code !== 'ES'),
    ).map((r) => {
      const defaultMode = getDefaultCalcMode(r.dest_code);
      const calcMode = r.calc_mode ?? defaultMode;
      const publishedCalcMode = r.published_calc_mode ?? calcMode;
      return {
        id: r.id,
        dest_code: r.dest_code,
        individualProfitPctText: formatValueForEsCLInput(r.individual_profit_pct * 100, 2),
        decimals: r.decimals,
        calcMode,
        publishedCalcMode,
        manualRateText: r.manual_rate !== null ? formatValueForEsCLInput(r.manual_rate, 8) : '',
        published_rate: r.published_rate,
      };
    });
    setRows(sorted);
  }, [originCode, routes, countryMap]);

  if (!originCode || !originCountry) return null;

  const canPublishToCalculator = CALCULATOR_ORIGINS.includes(originCode);
  const generalPctParsed = parseEsCLNumber(generalProfitText);
  const generalProfitDecimal =
    generalPctParsed !== null ? Math.max(0, Math.min(0.99, generalPctParsed / 100)) : null;

  const buildPayload = (publishToCalculator: boolean, pin?: string) => ({
    generalProfitPct: generalProfitDecimal,
    routes: rows.map((r) => {
      const indiv = parseEsCLNumber(r.individualProfitPctText) ?? 0;
      const manual = parseEsCLNumber(r.manualRateText);
      return {
        id: r.id,
        individualProfitPct: Math.max(0, Math.min(0.99, indiv / 100)),
        decimals: Math.max(0, Math.min(8, Math.trunc(r.decimals))),
        manualRate: manual !== null && manual > 0 ? manual : null,
        calcMode: r.calcMode,
      };
    }),
    publishToCalculator,
    pin,
  });

  const confirmToggleCalcMode = async () => {
    if (!pendingModeRow) return;
    const row = pendingModeRow;
    const nextMode: CalcMode = row.calcMode === 'MULTIPLY' ? 'DIVIDE' : 'MULTIPLY';
    const hadManual = (parseEsCLNumber(row.manualRateText) ?? 0) > 0;
    const destName = countryMap.get(row.dest_code)?.name || row.dest_code;
    setTogglingRouteId(row.id);
    try {
      const res = await adminApi.updateRouteCalcMode(row.id, nextMode);
      // Preserva borradores editados en otras filas al sincronizar rutas globales en segundo plano
      skipNextRouteSyncRef.current = true;
      setRows((prev) =>
        prev.map((item) => (item.id === row.id ? { ...item, calcMode: nextMode, manualRateText: '' } : item)),
      );
      onUpdated(res.routes, originCountry.general_profit_pct, false);
      setPendingModeRow(null);
      showToast(
        `${originCountry.name} → ${destName}: ${nextMode === 'DIVIDE' ? 'Dividir (÷)' : 'Multiplicar (×)'} guardado${
          hadManual ? ' (Tasa Manual limpiada)' : ''
        }`,
        'success',
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'No se pudo cambiar el tipo de cálculo', 'error');
    } finally {
      setTogglingRouteId(null);
    }
  };

  const handleSave = async (publishToCalculator: boolean, pin?: string) => {
    setSaving(true);
    try {
      const res = await adminApi.updateMatrix(originCode, buildPayload(publishToCalculator, pin));
      onUpdated(res.routes, generalProfitDecimal, publishToCalculator);
      showToast(
        publishToCalculator
          ? `Tasas de ${originCountry.name} publicadas en calculadora`
          : `Borrador de ${originCountry.name} guardado`,
        'success',
      );
      if (publishToCalculator) {
        setPinModalOpen(false);
        onClose();
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error guardando matriz', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleClearCountryManuals = () => {
    setRows((prev) => prev.map((r) => ({ ...r, manualRateText: '' })));
    showToast(`Tasas manuales de ${originCountry.name} limpiadas (presiona Guardar para confirmar)`, 'info');
  };

  return (
    <Modal
      open={!!originCode}
      onClose={onClose}
      fullScreenMobile
      desktopInset
      compactHeader
      icon={<SlidersHorizontal className="h-4 w-4 shrink-0 text-accent" />}
      title={
        <span className="inline-flex items-center gap-1.5">
          <span>Matriz:</span>
          <CountryFlag code={originCode} />
          <span>{originCountry.name}</span>
        </span>
      }
      maxWidthClass="max-w-2xl"
      footer={
        <div className={`grid gap-1.5 sm:gap-2 ${canPublishToCalculator ? 'grid-cols-3' : 'grid-cols-2'}`}>
          <Button
            variant="danger"
            disabled={saving}
            onClick={handleClearCountryManuals}
            className="h-full min-h-[36px] items-center justify-center gap-1.5 px-2 py-1 text-left text-xs leading-[1.15] sm:px-3"
          >
            <Eraser className="h-4 w-4 shrink-0" />
            <span>
              Borrar
              <br />
              Manuales
            </span>
          </Button>
          <Button
            variant="secondary"
            disabled={saving}
            onClick={() => void handleSave(false)}
            className="h-full min-h-[36px] items-center justify-center gap-1.5 px-2 py-1 text-left text-xs leading-[1.15] sm:px-3"
          >
            <SaveDraftIcon />
            <span>
              {saving ? 'Guardando...' : (
                <>
                  Guardar
                  <br />
                  Borrador
                </>
              )}
            </span>
          </Button>
          {canPublishToCalculator && (
            <Button
              disabled={saving}
              onClick={() => setPinModalOpen(true)}
              className="h-full min-h-[36px] items-center justify-center gap-1.5 px-2 py-1 text-left text-xs leading-[1.15] sm:px-3"
            >
              <PublishCalcIcon />
              <span>
                Enviar a
                <br />
                Calculadora
              </span>
            </Button>
          )}
        </div>
      }
    >
      <div className="space-y-1.5 sm:space-y-2">
        <div className="flex items-center justify-between gap-2 rounded-md border border-subtle bg-card-elevated/60 p-[5px] sm:p-2.5">
          <div className="min-w-0 flex-1 text-xs font-semibold text-muted">
            <span className="block">% Ganancia General (sobrescribe % indiv.)</span>
            <div className="mt-1 max-w-[186px]">
              <NumericInput
                mode="es-CL"
                min={0}
                max={99}
                step={0.5}
                maxDecimals={4}
                suffix="%"
                placeholder="Opcional (6,0)"
                ariaLabel="Porcentaje ganancia general"
                value={generalProfitText}
                onChange={setGeneralProfitText}
              />
            </div>
          </div>
          <div className="shrink-0 text-right tabular-nums">
            <div className="text-xs font-semibold text-muted">Compra USDT:</div>
            <div className="text-sm font-bold text-muted">
              <strong className="font-extrabold text-emerald-600 dark:text-emerald-400">
                {originCountry.usdt_buy_price ? formatNumberEsCL(originCountry.usdt_buy_price, 2, 4) : '-'}
              </strong>{' '}
              {originCountry.currency_code}
            </div>
            {!canPublishToCalculator && (
              <div className="mt-0.5 text-[11px] font-semibold text-amber-500">
                Solo borrador (no en calculadora)
              </div>
            )}
          </div>
        </div>

        <div className="space-y-1.5">
          {rows.map((r, idx) => {
            const dest = countryMap.get(r.dest_code);
            const manualNum = parseEsCLNumber(r.manualRateText);
            const manualParsed = manualNum !== null && manualNum > 0 ? manualNum : null;
            const indivNum = parseEsCLNumber(r.individualProfitPctText) ?? 0;

            const metrics =
              originCountry.usdt_buy_price && dest?.usdt_sell_price
                ? calculateRouteMetrics({
                    originCode,
                    destCode: r.dest_code,
                    originMinSend: originCountry.min_send_amount,
                    originUsdtBuy: originCountry.usdt_buy_price,
                    destUsdtSell: dest.usdt_sell_price,
                    generalProfitPct: generalProfitDecimal,
                    individualProfitPct: indivNum / 100,
                    decimals: r.decimals,
                    manualRate: manualParsed,
                    calcMode: r.calcMode,
                  })
                : null;

            const isPendingPublish =
              (metrics?.draftRate !== null &&
                metrics?.draftRate !== undefined &&
                r.published_rate !== null &&
                Math.abs(metrics.draftRate - r.published_rate) > 1e-8) ||
              r.calcMode !== r.publishedCalcMode;

            return (
              <div
                key={r.id}
                className={`overflow-hidden rounded-md surface-subcard text-xs ${
                  manualParsed !== null ? 'border-accent-subtle' : ''
                }`}
              >
                <div className="surface-subcard-header flex flex-wrap items-center justify-between gap-2 px-2 py-1 sm:px-3 sm:py-1.5">
                  <div className="flex items-center gap-1.5">
                    <span className="inline-flex items-center gap-1.5 text-sm font-bold text-primary">
                      <CountryFlag code={r.dest_code} />
                      <span>
                        {dest?.name || r.dest_code} ({dest?.currency_code || r.dest_code})
                      </span>
                    </span>
                    {manualParsed !== null && (
                      <span className="rounded bg-blue-600 px-1.5 py-0.5 text-[10px] font-bold text-white">MANUAL</span>
                    )}
                    {isPendingPublish && (
                      <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-600 dark:text-amber-400">
                        PENDIENTE
                      </span>
                    )}
                  </div>
                  <div className="text-right tabular-nums">
                    <span className="text-muted">Final: </span>
                    <strong className="text-sm text-accent">
                      {metrics ? formatNumberEsCL(metrics.draftRate, Math.min(2, r.decimals), r.decimals) : '-'}
                    </strong>
                    {metrics?.effectiveProfitPct !== null && metrics?.effectiveProfitPct !== undefined && (
                      <span className="ml-1.5 text-muted">
                        ({formatNumberEsCL(metrics.effectiveProfitPct * 100, 2, 2)}%)
                      </span>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5 p-[5px] sm:p-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-subtle bg-input/70 px-2 py-1 text-[11px] tabular-nums text-muted">
                    <span>
                      Tasa Auto:{' '}
                      <strong className="text-primary">
                        {metrics ? formatNumberEsCL(metrics.autoRate, Math.min(2, r.decimals), 8) : '-'}
                      </strong>
                    </span>
                    <span>
                      Publicada:{' '}
                      <strong className="text-primary">
                        {r.published_rate !== null
                          ? formatNumberEsCL(r.published_rate, Math.min(2, r.decimals), r.decimals)
                          : '-'}
                      </strong>
                    </span>
                  </div>

                  {/* Fila % Indiv. + Decimales + Modo (× / ÷) + Tasa Manual */}
                  <div className="grid grid-cols-[1.05fr_0.9fr_auto_1.55fr] items-end gap-1.5 sm:grid-cols-[1fr_0.85fr_auto_1.6fr] sm:gap-2">
                    <div className="text-[11px] text-muted">
                      <div className="mb-1 whitespace-nowrap">% Indiv. {generalProfitDecimal !== null ? '(Gral.)' : ''}</div>
                      <NumericInput
                        mode="es-CL"
                        min={0}
                        max={99}
                        step={0.5}
                        maxDecimals={2}
                        maxDigits={4}
                        maxLength={5}
                        suffix="%"
                        disabled={generalProfitDecimal !== null}
                        ariaLabel={`Porcentaje individual ${r.dest_code}`}
                        value={r.individualProfitPctText}
                        onChange={(formatted) =>
                          setRows((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, individualProfitPctText: formatted } : item,
                            ),
                          )
                        }
                      />
                    </div>
                    <div className="text-[11px] text-muted">
                      <div className="mb-1 whitespace-nowrap">Decimales</div>
                      <NumericInput
                        min={0}
                        max={8}
                        step={1}
                        decimals={0}
                        maxLength={1}
                        ariaLabel={`Decimales ${r.dest_code}`}
                        value={r.decimals}
                        onChange={(num) =>
                          setRows((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, decimals: num } : item)),
                          )
                        }
                      />
                    </div>
                    <div className="text-[11px] text-muted">
                      <div className="mb-1 text-center whitespace-nowrap">Modo</div>
                      <button
                        type="button"
                        disabled={saving || togglingRouteId !== null}
                        onClick={() => setPendingModeRow(r)}
                        title={
                          r.calcMode === 'DIVIDE'
                            ? 'Dividir (÷) — Clic para cambiar a Multiplicar (×)'
                            : 'Multiplicar (×) — Clic para cambiar a Dividir (÷)'
                        }
                        aria-label={`Tipo de cálculo ${r.dest_code}: ${r.calcMode === 'DIVIDE' ? 'Dividir' : 'Multiplicar'}`}
                        className={`flex h-[36px] w-[36px] cursor-pointer items-center justify-center rounded-md border text-base font-extrabold leading-none shadow-btn transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 ${
                          r.calcMode === 'DIVIDE'
                            ? 'border-accent-subtle bg-accent-soft text-accent hover:opacity-90'
                            : 'border-control bg-button-secondary text-primary hover:border-accent-subtle hover:bg-accent-soft hover:text-accent'
                        }`}
                      >
                        {togglingRouteId === r.id ? '…' : r.calcMode === 'DIVIDE' ? '÷' : '×'}
                      </button>
                    </div>
                    <div className="text-[11px] text-muted">
                      <div className="mb-1">Tasa Manual</div>
                      <NumericInput
                        mode="es-CL"
                        min={0}
                        step={0.01}
                        maxDecimals={8}
                        placeholder="Auto"
                        ariaLabel={`Tasa manual ${r.dest_code}`}
                        value={r.manualRateText}
                        onChange={(formatted) =>
                          setRows((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, manualRateText: formatted } : item)),
                          )
                        }
                      />
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <PinModal
        open={pinModalOpen}
        onClose={() => setPinModalOpen(false)}
        icon={<Send className="h-4 w-4 shrink-0 text-accent" />}
        title={originCode === 'PE' ? 'PIN Especial Perú' : 'PIN Operativo'}
        description={
          originCode === 'PE'
            ? 'Publicar la matriz de Perú requiere el PIN especial de Perú.'
            : 'Ingresa el PIN general para publicar en calculadora.'
        }
        loading={saving}
        loadingLabel={`Publicando tasas de ${originCountry.name}...`}
        onConfirm={(pin) => handleSave(true, pin)}
      />

      <LoadingOverlay
        open={(saving && !pinModalOpen) || togglingRouteId !== null}
        label={
          togglingRouteId !== null
            ? 'Guardando modo de cálculo y recalculando ruta...'
            : `Guardando borrador de ${originCountry.name}...`
        }
      />

      {pendingModeRow && (() => {
        const dest = countryMap.get(pendingModeRow.dest_code);
        const nextMode: CalcMode = pendingModeRow.calcMode === 'MULTIPLY' ? 'DIVIDE' : 'MULTIPLY';
        const hadManual = (parseEsCLNumber(pendingModeRow.manualRateText) ?? 0) > 0;
        const previewMetrics =
          originCountry.usdt_buy_price && dest?.usdt_sell_price
            ? calculateRouteMetrics({
                originCode,
                destCode: pendingModeRow.dest_code,
                originMinSend: originCountry.min_send_amount,
                originUsdtBuy: originCountry.usdt_buy_price,
                destUsdtSell: dest.usdt_sell_price,
                generalProfitPct: originCountry.general_profit_pct,
                individualProfitPct: (parseEsCLNumber(pendingModeRow.individualProfitPctText) ?? 0) / 100,
                decimals: pendingModeRow.decimals,
                manualRate: null,
                calcMode: nextMode,
              })
            : null;
        return (
          <ConfirmModal
            open
            onClose={() => {
              if (togglingRouteId === null) setPendingModeRow(null);
            }}
            onConfirm={confirmToggleCalcMode}
            loading={togglingRouteId !== null}
            variant="primary"
            icon={<ArrowLeftRight className="h-4 w-4 shrink-0 text-accent" />}
            title="Cambiar Tipo de Cálculo"
            confirmLabel="Aceptar"
            cancelLabel="Cancelar"
            description={
              <div className="space-y-2 text-xs leading-relaxed">
                <p>
                  Se cambiará{' '}
                  <strong className="text-primary">
                    {originCountry.name} → {dest?.name || pendingModeRow.dest_code}
                  </strong>{' '}
                  de{' '}
                  <strong className="text-primary">
                    {pendingModeRow.calcMode === 'DIVIDE' ? 'Dividir (÷)' : 'Multiplicar (×)'}
                  </strong>{' '}
                  a{' '}
                  <strong className="text-accent">
                    {nextMode === 'DIVIDE' ? 'Dividir (÷)' : 'Multiplicar (×)'}
                  </strong>
                  .
                </p>
                {previewMetrics?.draftRate !== null && previewMetrics?.draftRate !== undefined && (
                  <p className="rounded border border-subtle bg-input px-2.5 py-1.5 tabular-nums text-muted">
                    Nueva tasa borrador estimada:{' '}
                    <strong className="text-primary">
                      {formatNumberEsCL(
                        previewMetrics.draftRate,
                        Math.min(2, pendingModeRow.decimals),
                        pendingModeRow.decimals,
                      )}
                    </strong>
                  </p>
                )}
                {hadManual && (
                  <p className="rounded border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 font-semibold text-amber-600 dark:text-amber-400">
                    La Tasa Manual actual se limpiará automáticamente al aceptar.
                  </p>
                )}
                <p className="text-[11px] text-muted">
                  Se guarda de inmediato en borrador. La calculadora pública no cambiará hasta publicar la matriz.
                </p>
              </div>
            }
          />
        );
      })()}
    </Modal>
  );
}
