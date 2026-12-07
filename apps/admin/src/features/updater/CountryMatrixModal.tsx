import { calculateRouteMetrics, formatNumberEsCL, type CountryCode } from '@wcambios/domain';
import { Button, Modal, useToast } from '@wcambios/ui';
import { useEffect, useMemo, useState } from 'react';
import { PinModal } from '../../components/PinModal.tsx';
import { adminApi } from '../../services/adminApi.ts';
import type { CountryRow, ExchangeRouteRow } from '../../types/admin.ts';

interface CountryMatrixModalProps {
  originCode: CountryCode | null;
  onClose: () => void;
  countries: CountryRow[];
  routes: ExchangeRouteRow[];
  onUpdated: (routes: ExchangeRouteRow[], generalProfitPct: number | null) => void;
}

interface EditableRoute {
  id: string;
  dest_code: CountryCode;
  individualProfitPctText: string;
  decimals: number;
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
  const [pinModalOpen, setPinModalOpen] = useState(false);

  const countryMap = useMemo(() => new Map(countries.map((c) => [c.code, c])), [countries]);
  const originCountry = originCode ? countryMap.get(originCode) : undefined;

  useEffect(() => {
    if (!originCode) return;
    const g = countryMap.get(originCode)?.general_profit_pct;
    setGeneralProfitText(g !== null && g !== undefined ? String((g * 100).toFixed(2)) : '');
    const filtered = routes
      .filter((r) => r.origin_code === originCode && r.dest_code !== 'ES')
      .map((r) => ({
        id: r.id,
        dest_code: r.dest_code,
        individualProfitPctText: String((r.individual_profit_pct * 100).toFixed(2)),
        decimals: r.decimals,
        manualRateText: r.manual_rate !== null ? String(r.manual_rate) : '',
        published_rate: r.published_rate,
      }));
    setRows(filtered);
  }, [originCode, routes, countryMap]);

  if (!originCode || !originCountry) return null;

  const generalProfitDecimal =
    generalProfitText.trim() !== '' && Number.isFinite(Number(generalProfitText))
      ? Math.max(0, Math.min(0.99, Number(generalProfitText) / 100))
      : null;

  const buildPayload = (publishToCalculator: boolean, pin?: string) => ({
    generalProfitPct: generalProfitDecimal,
    routes: rows.map((r) => ({
      id: r.id,
      individualProfitPct: Math.max(0, Math.min(0.99, (Number(r.individualProfitPctText) || 0) / 100)),
      decimals: Math.max(0, Math.min(8, Math.trunc(r.decimals))),
      manualRate:
        r.manualRateText.trim() !== '' && Number(r.manualRateText) > 0 ? Number(r.manualRateText) : null,
    })),
    publishToCalculator,
    pin,
  });

  const handleSave = async (publishToCalculator: boolean, pin?: string) => {
    setSaving(true);
    try {
      const res = await adminApi.updateMatrix(originCode, buildPayload(publishToCalculator, pin));
      onUpdated(res.routes, generalProfitDecimal);
      showToast(
        publishToCalculator
          ? `Tasas de ${originCountry.name} publicadas en calculadora`
          : `Borrador de ${originCountry.name} guardado`,
        'success',
      );
      setPinModalOpen(false);
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error guardando matriz', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={!!originCode} onClose={onClose} title={`Matriz: ${originCountry.name}`} maxWidthClass="max-w-2xl">
      <div className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3 rounded-xl border border-subtle bg-card-elevated/60 p-3">
          <label className="text-xs font-semibold text-muted">
            % Ganancia General (opcional)
            <input
              type="number"
              step="0.01"
              value={generalProfitText}
              onChange={(e) => setGeneralProfitText(e.target.value)}
              placeholder="Ej: 6.0"
              className="mt-1 block min-h-[42px] w-36 rounded-lg border border-subtle bg-input px-2.5 text-sm font-bold tabular-nums text-primary"
            />
          </label>
          <span className="text-xs tabular-nums text-muted">
            Compra USDT: <strong>{originCountry.usdt_buy_price ?? '-'}</strong>
          </span>
        </div>

        <div className="space-y-2">
          {rows.map((r, idx) => {
            const dest = countryMap.get(r.dest_code);
            const metrics =
              originCountry.usdt_buy_price && dest?.usdt_sell_price
                ? calculateRouteMetrics({
                    originCode,
                    destCode: r.dest_code,
                    originMinSend: originCountry.min_send_amount,
                    originUsdtBuy: originCountry.usdt_buy_price,
                    destUsdtSell: dest.usdt_sell_price,
                    generalProfitPct: generalProfitDecimal,
                    individualProfitPct: (Number(r.individualProfitPctText) || 0) / 100,
                    decimals: r.decimals,
                    manualRate:
                      r.manualRateText.trim() !== '' && Number(r.manualRateText) > 0
                        ? Number(r.manualRateText)
                        : null,
                  })
                : null;

            return (
              <div key={r.id} className="rounded-xl border border-subtle bg-card-elevated/50 p-3 text-xs">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-sm font-bold text-primary">
                    → {dest?.name || r.dest_code} ({r.dest_code})
                  </span>
                  <div className="text-right tabular-nums">
                    <span className="text-muted">Final: </span>
                    <strong className="text-sm text-accent">{metrics?.draftRate ?? '-'}</strong>
                    {metrics?.effectiveProfitPct !== null && metrics?.effectiveProfitPct !== undefined && (
                      <span className="ml-2 text-muted">
                        ({formatNumberEsCL(metrics.effectiveProfitPct * 100, 2, 2)}%)
                      </span>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <label className="text-[11px] text-muted">
                    % Indiv.
                    <input
                      type="number"
                      step="0.01"
                      value={r.individualProfitPctText}
                      onChange={(e) =>
                        setRows((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, individualProfitPctText: e.target.value } : item,
                          ),
                        )
                      }
                      className="mt-1 min-h-[38px] w-full rounded-lg border border-subtle bg-input px-2 font-bold tabular-nums text-primary"
                    />
                  </label>
                  <label className="text-[11px] text-muted">
                    Decimales
                    <input
                      type="number"
                      min={0}
                      max={8}
                      value={r.decimals}
                      onChange={(e) =>
                        setRows((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, decimals: Number(e.target.value) } : item)),
                        )
                      }
                      className="mt-1 min-h-[38px] w-full rounded-lg border border-subtle bg-input px-2 font-bold tabular-nums text-primary"
                    />
                  </label>
                  <label className="text-[11px] text-muted">
                    Tasa Manual
                    <input
                      type="number"
                      step="any"
                      value={r.manualRateText}
                      onChange={(e) =>
                        setRows((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, manualRateText: e.target.value } : item)),
                        )
                      }
                      placeholder="Auto"
                      className="mt-1 min-h-[38px] w-full rounded-lg border border-subtle bg-input px-2 font-bold tabular-nums text-primary"
                    />
                  </label>
                </div>
              </div>
            );
          })}
        </div>

        <div className="grid grid-cols-2 gap-2 pt-2">
          <Button variant="secondary" disabled={saving} onClick={() => void handleSave(false)}>
            Guardar Borrador
          </Button>
          <Button disabled={saving} onClick={() => setPinModalOpen(true)}>
            Enviar a Calculadora
          </Button>
        </div>
      </div>

      <PinModal
        open={pinModalOpen}
        onClose={() => setPinModalOpen(false)}
        title={originCode === 'PE' ? 'PIN Especial Perú' : 'PIN Operativo'}
        description={
          originCode === 'PE'
            ? 'Publicar la matriz de Perú requiere el PIN especial de Perú.'
            : 'Ingresa el PIN general para publicar en calculadora.'
        }
        loading={saving}
        onConfirm={(pin) => handleSave(true, pin)}
      />
    </Modal>
  );
}
