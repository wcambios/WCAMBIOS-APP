import { Button, Modal, useToast } from '@wcambios/ui';
import { useEffect, useState } from 'react';
import { adminApi } from '../../services/adminApi.ts';
import type { CountryRow, ExchangeRouteRow } from '../../types/admin.ts';

interface UsdtPricesModalProps {
  open: boolean;
  onClose: () => void;
  countries: CountryRow[];
  onSaved: (countries: CountryRow[], routes: ExchangeRouteRow[]) => void;
}

export function UsdtPricesModal({ open, onClose, countries, onSaved }: UsdtPricesModalProps) {
  const { showToast } = useToast();
  const [rows, setRows] = useState<CountryRow[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setRows(countries.filter((c) => c.code !== 'ES').map((c) => ({ ...c })));
    }
  }, [open, countries]);

  const updateRow = (code: string, field: keyof CountryRow, val: number) => {
    setRows((prev) => prev.map((r) => (r.code === code ? { ...r, [field]: val } : r)));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const payload = rows.map((r) => ({
        code: r.code,
        minSendAmount: Number(r.min_send_amount) || 0,
        usdtSpread: Number(r.usdt_spread) || 0,
        usdtBuyPrice: Number(r.usdt_buy_price) || 0,
        usdtSellPrice: Number(r.usdt_sell_price) || 0,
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
    <Modal open={open} onClose={onClose} title="Precios USDT y Spread" maxWidthClass="max-w-2xl">
      <div className="space-y-3">
        {rows.map((r) => (
          <div key={r.code} className="rounded-xl border border-subtle bg-card-elevated/60 p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-sm font-extrabold text-primary">
                {r.name} ({r.currency_code})
              </span>
              <span className="text-[11px] tabular-nums text-muted">
                P2P Compra: {r.p2p_buy_current ?? '-'} · Venta: {r.p2p_sell_current ?? '-'}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <label className="text-[11px] text-muted">
                Compra USDT
                <input
                  type="number"
                  step="any"
                  value={r.usdt_buy_price ?? 0}
                  onChange={(e) => updateRow(r.code, 'usdt_buy_price', Number(e.target.value))}
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-subtle bg-input px-2 text-sm font-bold tabular-nums text-primary"
                />
              </label>
              <label className="text-[11px] text-muted">
                Venta USDT
                <input
                  type="number"
                  step="any"
                  value={r.usdt_sell_price ?? 0}
                  onChange={(e) => updateRow(r.code, 'usdt_sell_price', Number(e.target.value))}
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-subtle bg-input px-2 text-sm font-bold tabular-nums text-primary"
                />
              </label>
              <label className="text-[11px] text-muted">
                Spread
                <input
                  type="number"
                  step="any"
                  value={r.usdt_spread}
                  onChange={(e) => updateRow(r.code, 'usdt_spread', Number(e.target.value))}
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-subtle bg-input px-2 text-sm font-bold tabular-nums text-primary"
                />
              </label>
              <label className="text-[11px] text-muted">
                Envío Base
                <input
                  type="number"
                  step="any"
                  value={r.min_send_amount}
                  onChange={(e) => updateRow(r.code, 'min_send_amount', Number(e.target.value))}
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-subtle bg-input px-2 text-sm font-bold tabular-nums text-primary"
                />
              </label>
            </div>
          </div>
        ))}
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button onClick={() => void handleSave()} disabled={saving}>
            {saving ? 'Guardando...' : 'Guardar USDT y Recalcular'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
