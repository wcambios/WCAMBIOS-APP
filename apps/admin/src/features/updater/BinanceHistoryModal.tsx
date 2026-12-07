import { formatNumberEsCL } from '@wcambios/domain';
import { Button, Modal, Spinner } from '@wcambios/ui';
import { RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { adminApi } from '../../services/adminApi.ts';
import type { P2PHistoryRow } from '../../types/admin.ts';

interface BinanceHistoryModalProps {
  open: boolean;
  onClose: () => void;
  onRequestSync: () => void;
}

export function BinanceHistoryModal({ open, onClose, onRequestSync }: BinanceHistoryModalProps) {
  const [history, setHistory] = useState<P2PHistoryRow[]>([]);
  const [lastSyncAt, setLastSyncAt] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    adminApi
      .getBinanceHistory()
      .then((res) => {
        setHistory(res.history);
        setLastSyncAt(res.lastSyncAt || res.history[0]?.new_timestamp || '');
      })
      .finally(() => setLoading(false));
  }, [open]);

  return (
    <Modal open={open} onClose={onClose} title="Historial Promedio Binance P2P" maxWidthClass="max-w-2xl">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-muted">Última ejecución: {lastSyncAt || 'Sin registro'}</span>
          <Button onClick={onRequestSync} className="text-xs">
            <RefreshCw className="h-4 w-4" />
            Sincronizar Binance Ahora
          </Button>
        </div>

        {loading ? (
          <Spinner label="Cargando lote Binance P2P..." />
        ) : (
          <div className="space-y-2">
            {history.map((row) => (
              <div key={row.id} className="rounded-xl border border-subtle bg-card-elevated/60 p-3 text-xs">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-sm font-extrabold text-primary">{row.country_code}</span>
                  <span className="tabular-nums text-[11px] text-muted">{row.new_timestamp}</span>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <div className="rounded-lg bg-input p-2">
                    <div className="font-semibold text-emerald-400">COMPRA USDT</div>
                    <div className="tabular-nums text-primary">
                      Ant: {row.buy_prev ?? '-'} → Nuevo: <strong>{row.buy_new ?? '-'}</strong>
                    </div>
                    {row.buy_diff_pct !== null && (
                      <div className="tabular-nums text-muted">
                        Var: {formatNumberEsCL(row.buy_diff_pct * 100, 2, 2)}%
                      </div>
                    )}
                    {row.buy_outliers_text && (
                      <div className="mt-1 truncate text-[10px] text-amber-400">
                        Outliers: {row.buy_outliers_text}
                      </div>
                    )}
                  </div>
                  <div className="rounded-lg bg-input p-2">
                    <div className="font-semibold text-sky-400">VENTA USDT</div>
                    <div className="tabular-nums text-primary">
                      Ant: {row.sell_prev ?? '-'} → Nuevo: <strong>{row.sell_new ?? '-'}</strong>
                    </div>
                    {row.sell_diff_pct !== null && (
                      <div className="tabular-nums text-muted">
                        Var: {formatNumberEsCL(row.sell_diff_pct * 100, 2, 2)}%
                      </div>
                    )}
                    {row.sell_outliers_text && (
                      <div className="mt-1 truncate text-[10px] text-amber-400">
                        Outliers: {row.sell_outliers_text}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
}
