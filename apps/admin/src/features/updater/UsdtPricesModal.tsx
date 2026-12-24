import {
  ALL_COUNTRY_ORDER,
  COUNTRIES,
  formatNumberEsCL,
  formatNumberInputEsCL,
  formatValueForEsCLInput,
  parseEsCLNumber,
  type CountryCode,
} from '@wcambios/domain';
import { Button, CountryFlag, LoadingOverlay, Modal, NumericInput, useToast } from '@wcambios/ui';
import { DollarSign, RotateCcw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { adminApi } from '../../services/adminApi.ts';
import type { CountryRow, ExchangeRouteRow } from '../../types/admin.ts';

interface UsdtPricesModalProps {
  open: boolean;
  onClose: () => void;
  countries: CountryRow[];
  onSaved: (countries: CountryRow[], routes: ExchangeRouteRow[]) => void;
}

interface EditableUsdtRow {
  code: CountryCode;
  name: string;
  currency_code: string;
  p2p_buy_current: number | null;
  p2p_sell_current: number | null;
  minSendText: string;
  spreadText: string;
  buyText: string;
  sellText: string;
}

export function UsdtPricesModal({ open, onClose, countries, onSaved }: UsdtPricesModalProps) {
  const { showToast } = useToast();
  const [rows, setRows] = useState<EditableUsdtRow[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const rank = new Map(ALL_COUNTRY_ORDER.map((c, idx) => [c, idx]));
    const sorted = [...countries]
      .sort((a, b) => (rank.get(a.code) ?? 99) - (rank.get(b.code) ?? 99))
      .map((c) => ({
        code: c.code,
        name: c.name,
        currency_code: c.currency_code,
        p2p_buy_current: c.p2p_buy_current,
        p2p_sell_current: c.p2p_sell_current,
        minSendText: formatValueForEsCLInput(c.min_send_amount ?? 0, 2),
        spreadText: formatValueForEsCLInput(c.usdt_spread ?? 0, 6),
        buyText: c.usdt_buy_price !== null ? formatValueForEsCLInput(c.usdt_buy_price, 6) : '',
        sellText: c.usdt_sell_price !== null ? formatValueForEsCLInput(c.usdt_sell_price, 6) : '',
      }));
    setRows(sorted);
  }, [open, countries]);

  const updateField = (
    code: CountryCode,
    field: 'minSendText' | 'spreadText' | 'buyText' | 'sellText',
    val: string,
    maxDecimals = 6,
  ) => {
    const formatted = formatNumberInputEsCL(val, maxDecimals);
    setRows((prev) => prev.map((r) => (r.code === code ? { ...r, [field]: formatted } : r)));
  };

  const resetRowFromP2P = (code: CountryCode) => {
    setRows((prev) =>
      prev.map((r) => {
        if (r.code !== code) return r;
        const spread = parseEsCLNumber(r.spreadText) ?? 0;
        const buy = r.p2p_buy_current !== null ? Number((r.p2p_buy_current + spread).toFixed(4)) : 0;
        const sell = r.p2p_sell_current !== null ? Number(Math.max(0.0001, r.p2p_sell_current - spread).toFixed(4)) : 0;
        return {
          ...r,
          buyText: r.p2p_buy_current !== null ? formatValueForEsCLInput(buy, 6) : r.buyText,
          sellText: r.p2p_sell_current !== null ? formatValueForEsCLInput(sell, 6) : r.sellText,
        };
      }),
    );
  };

  const resetAllFromP2P = () => {
    setRows((prev) =>
      prev.map((r) => {
        const spread = parseEsCLNumber(r.spreadText) ?? 0;
        return {
          ...r,
          buyText:
            r.p2p_buy_current !== null
              ? formatValueForEsCLInput(Number((r.p2p_buy_current + spread).toFixed(4)), 6)
              : r.buyText,
          sellText:
            r.p2p_sell_current !== null
              ? formatValueForEsCLInput(Number(Math.max(0.0001, r.p2p_sell_current - spread).toFixed(4)), 6)
              : r.sellText,
        };
      }),
    );
    showToast('Valores restaurados desde P2P ± Spread', 'info');
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const payload = rows.map((r) => ({
        code: r.code,
        minSendAmount: Math.max(0, parseEsCLNumber(r.minSendText) ?? 0),
        usdtSpread: Math.max(0, parseEsCLNumber(r.spreadText) ?? 0),
        usdtBuyPrice: Math.max(0, parseEsCLNumber(r.buyText) ?? 0),
        usdtSellPrice: Math.max(0, parseEsCLNumber(r.sellText) ?? 0),
      }));
      const res = await adminApi.updateUsdtRows(payload);
      onSaved(res.countries, res.routes);
      showToast('Precios USDT actualizados y tasas recalculadas', 'success');
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error guardando USDT', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      fullScreenMobile
      desktopInset
      compactHeader
      icon={<DollarSign className="h-4 w-4 shrink-0 text-amber-500" />}
      title="Precios USDT y Spread"
      maxWidthClass="max-w-2xl"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button onClick={() => void handleSave()} disabled={saving}>
            {saving ? 'Guardando...' : 'Guardar USDT y Recalcular'}
          </Button>
        </div>
      }
    >
      <div className="space-y-1.5 sm:space-y-2.5">
        <div className="flex justify-end">
          <Button variant="secondary" onClick={resetAllFromP2P} className="text-xs">
            <RotateCcw className="h-3.5 w-3.5" />
            Restaurar Todos desde P2P ± Spread
          </Button>
        </div>

        {rows.map((r) => (
          <div key={r.code} className="overflow-hidden rounded-md surface-subcard">
            <div className="surface-subcard-header flex flex-wrap items-center justify-between gap-1.5 px-[5px] py-[5px] sm:px-2.5 sm:py-1.5">
              <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-primary">
                <CountryFlag code={r.code} />
                <span>{r.name} ({r.currency_code})</span>
              </span>
              <div className="flex items-center gap-1.5 text-[11px] tabular-nums text-muted">
                <span className="sm:hidden">
                  P2P V:{' '}
                  <strong className="text-rose-600 dark:text-rose-400">
                    {r.p2p_sell_current !== null ? formatNumberEsCL(r.p2p_sell_current, 2, 4) : '-'}
                  </strong>{' '}
                  · C:{' '}
                  <strong className="text-emerald-600 dark:text-emerald-400">
                    {r.p2p_buy_current !== null ? formatNumberEsCL(r.p2p_buy_current, 2, 4) : '-'}
                  </strong>
                </span>
                <span className="hidden sm:inline">
                  P2P C:{' '}
                  <strong className="text-emerald-600 dark:text-emerald-400">
                    {r.p2p_buy_current !== null ? formatNumberEsCL(r.p2p_buy_current, 2, 4) : '-'}
                  </strong>{' '}
                  · V:{' '}
                  <strong className="text-rose-600 dark:text-rose-400">
                    {r.p2p_sell_current !== null ? formatNumberEsCL(r.p2p_sell_current, 2, 4) : '-'}
                  </strong>
                </span>
                {(r.p2p_buy_current !== null || r.p2p_sell_current !== null) && (
                  <button
                    type="button"
                    onClick={() => resetRowFromP2P(r.code)}
                    title="Restaurar desde P2P ± Spread"
                    className="inline-flex cursor-pointer items-center gap-1 rounded border border-control bg-button-secondary px-2 py-0.5 text-[10px] font-bold text-accent shadow-btn transition hover:border-accent-subtle hover:bg-accent-soft"
                  >
                    <RotateCcw className="h-3 w-3" /> P2P
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-[22fr_18fr_30fr_30fr] gap-1 p-[5px] sm:grid-cols-[20fr_20fr_30fr_30fr] sm:gap-2 sm:p-2">
              <div className="min-w-0 text-[11px] leading-tight text-muted">
                <div className="truncate whitespace-nowrap">Envío Mín. ({r.currency_code})</div>
                <div className="mt-0.5">
                  <NumericInput
                    mode="es-CL"
                    min={0}
                    step={1}
                    maxDecimals={2}
                    hideMobileControls
                    ariaLabel={`Envío mínimo ${r.code}`}
                    value={r.minSendText}
                    onChange={(val) => updateField(r.code, 'minSendText', val, 2)}
                  />
                </div>
              </div>
              <div className="min-w-0 text-[11px] leading-tight text-muted">
                <div className="truncate whitespace-nowrap">Spread ({r.currency_code})</div>
                <div className="mt-0.5">
                  <NumericInput
                    mode="es-CL"
                    min={0}
                    step={0.1}
                    maxDecimals={6}
                    hideMobileControls
                    ariaLabel={`Spread ${r.code}`}
                    value={r.spreadText}
                    onChange={(val) => updateField(r.code, 'spreadText', val, 6)}
                  />
                </div>
              </div>
              <div className="min-w-0 text-[11px] leading-tight text-muted">
                <div className="truncate whitespace-nowrap">Compra USDT ({r.currency_code})</div>
                <div className="mt-0.5">
                  <NumericInput
                    mode="es-CL"
                    min={0}
                    step={0.5}
                    maxDecimals={6}
                    ariaLabel={`Compra USDT ${r.code}`}
                    value={r.buyText}
                    onChange={(val) => updateField(r.code, 'buyText', val, 6)}
                    inputClassName="text-emerald-600 dark:text-emerald-400"
                  />
                </div>
              </div>
              <div className="min-w-0 text-[11px] leading-tight text-muted">
                <div className="truncate whitespace-nowrap">Venta USDT ({r.currency_code})</div>
                <div className="mt-0.5">
                  <NumericInput
                    mode="es-CL"
                    min={0}
                    step={0.5}
                    maxDecimals={6}
                    ariaLabel={`Venta USDT ${r.code}`}
                    value={r.sellText}
                    onChange={(val) => updateField(r.code, 'sellText', val, 6)}
                    inputClassName="text-rose-600 dark:text-rose-400"
                  />
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
      <LoadingOverlay open={open && saving} label="Guardando precios USDT y recalculando..." />
    </Modal>
  );
}
