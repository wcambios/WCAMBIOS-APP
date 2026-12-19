import { ALL_COUNTRY_ORDER, COUNTRIES, formatNumberEsCL, type CountryCode } from '@wcambios/domain';
import { Button, CountryFlag, Input, Modal, Spinner } from '@wcambios/ui';
import { Calendar, Check, ChevronDown, History, RefreshCw } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { adminApi } from '../../services/adminApi.ts';
import type { P2PHistoryBatchInfo, P2PHistoryRow } from '../../types/admin.ts';
import { HistoryDatePickerModal } from './HistoryDatePickerModal.tsx';

interface BinanceHistoryModalProps {
  open: boolean;
  onClose: () => void;
  onRequestSync: () => void;
  refreshVersion?: number;
}

export function BinanceHistoryModal({
  open,
  onClose,
  onRequestSync,
  refreshVersion = 0,
}: BinanceHistoryModalProps) {
  const [history, setHistory] = useState<P2PHistoryRow[]>([]);
  const [batches, setBatches] = useState<P2PHistoryBatchInfo[]>([]);
  const [availableDates, setAvailableDates] = useState<string[]>([]);
  const [selectedBatch, setSelectedBatch] = useState('');
  const [selectedDate, setSelectedDate] = useState('');
  const [lastSyncAt, setLastSyncAt] = useState('');
  const [countryFilter, setCountryFilter] = useState('');
  const [loading, setLoading] = useState(false);

  const [calendarOpen, setCalendarOpen] = useState(false);
  const [batchPickerOpen, setBatchPickerOpen] = useState(false);

  const fetchHistory = async (params?: { batchId?: string; date?: string }) => {
    setLoading(true);
    try {
      const res = await adminApi.getBinanceHistory(params);
      setHistory(res.history);
      setBatches(res.batches || []);
      setAvailableDates(res.availableDates || []);
      setLastSyncAt(res.lastSyncAt || res.history[0]?.new_timestamp || '');
      if (params?.batchId) {
        setSelectedBatch(params.batchId);
      } else if (res.history[0]?.batch_id) {
        setSelectedBatch(res.history[0].batch_id);
      } else {
        setSelectedBatch(res.batches[0]?.batch_id || '');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    setSelectedBatch('');
    setSelectedDate('');
    void fetchHistory();
  }, [open, refreshVersion]);

  const activeBatchInfo = useMemo(
    () => batches.find((b) => b.batch_id === selectedBatch) || batches[0] || null,
    [batches, selectedBatch],
  );

  const sortedFiltered = useMemo(() => {
    const rank = new Map<string, number>(ALL_COUNTRY_ORDER.map((c, idx) => [c, idx]));
    const q = countryFilter.trim().toLowerCase();
    return [...history]
      .sort((a, b) => (rank.get(a.country_code) ?? 99) - (rank.get(b.country_code) ?? 99))
      .filter((row) => {
        if (!q) return true;
        const name = COUNTRIES[row.country_code as CountryCode]?.name || row.country_code;
        return name.toLowerCase().includes(q) || row.country_code.toLowerCase().includes(q);
      });
  }, [history, countryFilter]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      fullScreenMobile
      desktopInset
      compactHeader
      icon={<History className="h-4 w-4 shrink-0 text-sky-500" />}
      title="Historial Promedio Binance P2P"
      maxWidthClass="max-w-2xl"
      bodyClassName="flex min-h-0 flex-1 flex-col overflow-hidden p-[5px] sm:p-3"
    >
      <div className="shrink-0 space-y-1.5 border-b border-subtle pb-1.5 sm:space-y-2 sm:pb-2">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0 flex-1 text-xs leading-tight text-muted">
            <div className="truncate">
              Última ejecución: <strong className="tabular-nums text-primary">{lastSyncAt || 'Sin registro'}</strong>
            </div>
            {history[0]?.prev_timestamp && (
              <div className="truncate">
                F. Anterior: <span className="tabular-nums">{history[0].prev_timestamp}</span>
              </div>
            )}
          </div>
          <Button onClick={onRequestSync} className="shrink-0 whitespace-nowrap px-2.5 text-xs">
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Sync Binance</span>
          </Button>
        </div>

        <div className="grid gap-1.5 sm:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)] sm:gap-2">
          {/* Calendario a la izquierda + Selector personalizado de lote a la derecha (sin select nativo) */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCalendarOpen(true)}
              title="Filtrar por fecha en calendario"
              className={`inline-flex min-h-[36px] shrink-0 cursor-pointer items-center gap-1.5 rounded-md border px-2.5 text-xs font-bold shadow-btn transition ${
                selectedDate
                  ? 'selected-subtle'
                  : 'border-control bg-button-secondary text-primary hover:border-accent-subtle hover:bg-accent-soft'
              }`}
            >
              <Calendar className="h-4 w-4 text-accent" />
              <span className="tabular-nums">{selectedDate || 'Fecha'}</span>
            </button>

            <button
              type="button"
              onClick={() => setBatchPickerOpen(true)}
              disabled={batches.length === 0}
              className="flex min-h-[36px] min-w-0 flex-1 cursor-pointer items-center justify-between gap-2 rounded-md border border-control bg-button-secondary px-3 text-left text-xs font-bold text-primary shadow-btn transition hover:border-accent-subtle hover:bg-accent-soft disabled:cursor-not-allowed disabled:opacity-50"
            >
              <span className="truncate tabular-nums">
                {activeBatchInfo
                  ? `Lote: ${activeBatchInfo.new_timestamp || activeBatchInfo.batch_id.slice(0, 8)}`
                  : selectedDate
                    ? `Sin lotes el ${selectedDate}`
                    : 'Sin lotes'}
              </span>
              <ChevronDown className="h-4 w-4 shrink-0 text-muted" />
            </button>
          </div>

          <Input
            type="text"
            value={countryFilter}
            onChange={(e) => setCountryFilter(e.target.value)}
            onClear={() => setCountryFilter('')}
            placeholder="Filtrar país..."
            className="rounded-md px-3 text-xs font-normal sm:text-xs"
          />
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pt-1.5 pr-0.5 sm:pt-2">
        {loading ? (
          <Spinner label="Cargando lote Binance P2P..." />
        ) : (
          <div className="space-y-1.5 sm:space-y-2">
            {sortedFiltered.map((row) => {
              const meta = COUNTRIES[row.country_code as CountryCode];
              const buyOutliers = row.buy_outliers_text ? row.buy_outliers_text.split(',').filter(Boolean) : [];
              const sellOutliers = row.sell_outliers_text ? row.sell_outliers_text.split(',').filter(Boolean) : [];
              return (
                <div key={row.id} className="overflow-hidden rounded-md surface-subcard text-xs">
                  <div className="surface-subcard-header flex flex-wrap items-center justify-between gap-1.5 px-[5px] py-[5px] sm:px-2.5 sm:py-1.5">
                    <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-primary">
                      <CountryFlag code={row.country_code as CountryCode} />
                      <span>{meta?.name || row.country_code}</span>
                    </span>
                    <span className="tabular-nums text-[11px] font-medium text-muted">
                      {row.prev_timestamp ? `${row.prev_timestamp} → ` : ''}
                      {row.new_timestamp}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 p-[5px] sm:p-2">
                    <div className="space-y-0.5 rounded border border-subtle bg-input p-[5px] leading-tight sm:p-2">
                      <div className="font-semibold text-emerald-600 dark:text-emerald-400">COMPRA USDT</div>
                      <div className="tabular-nums text-muted">
                        Ant:{' '}
                        <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                          {row.buy_prev !== null ? formatNumberEsCL(row.buy_prev, 2, 4) : '-'}
                        </span>{' '}
                        → Nvo:{' '}
                        <strong className="text-emerald-600 dark:text-emerald-400">
                          {row.buy_new !== null ? formatNumberEsCL(row.buy_new, 2, 4) : '-'}
                        </strong>
                      </div>
                      {row.buy_diff_pct !== null && (
                        <div
                          className={`tabular-nums font-semibold ${
                            (row.buy_diff ?? 0) >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'
                          }`}
                        >
                          Dif: {row.buy_diff !== null ? formatNumberEsCL(row.buy_diff, 2, 4) : '-'} (
                          {formatNumberEsCL(row.buy_diff_pct * 100, 2, 2)}%)
                        </div>
                      )}
                      {buyOutliers.length > 0 && (
                        <div className="break-words text-[10px] text-amber-600 dark:text-amber-400">
                          Outliers ({buyOutliers.length}): {row.buy_outliers_text}
                        </div>
                      )}
                    </div>

                    <div className="space-y-0.5 rounded border border-subtle bg-input p-[5px] leading-tight sm:p-2">
                      <div className="font-semibold text-rose-600 dark:text-rose-400">VENTA USDT</div>
                      <div className="tabular-nums text-muted">
                        Ant:{' '}
                        <span className="font-semibold text-rose-600 dark:text-rose-400">
                          {row.sell_prev !== null ? formatNumberEsCL(row.sell_prev, 2, 4) : '-'}
                        </span>{' '}
                        → Nvo:{' '}
                        <strong className="text-rose-600 dark:text-rose-400">
                          {row.sell_new !== null ? formatNumberEsCL(row.sell_new, 2, 4) : '-'}
                        </strong>
                      </div>
                      {row.sell_diff_pct !== null && (
                        <div
                          className={`tabular-nums font-semibold ${
                            (row.sell_diff ?? 0) >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'
                          }`}
                        >
                          Dif: {row.sell_diff !== null ? formatNumberEsCL(row.sell_diff, 2, 4) : '-'} (
                          {formatNumberEsCL(row.sell_diff_pct * 100, 2, 2)}%)
                        </div>
                      )}
                      {sellOutliers.length > 0 && (
                        <div className="break-words text-[10px] text-amber-600 dark:text-amber-400">
                          Outliers ({sellOutliers.length}): {row.sell_outliers_text}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
            {sortedFiltered.length === 0 && (
              <p className="py-6 text-center text-xs text-muted">
                {selectedDate ? `Sin registros el ${selectedDate}` : 'Sin registros para mostrar'}
              </p>
            )}
          </div>
        )}
      </div>

      <HistoryDatePickerModal
        open={calendarOpen}
        onClose={() => setCalendarOpen(false)}
        selectedDate={selectedDate}
        availableDates={availableDates}
        onSelectDate={(dateStr) => {
          setSelectedDate(dateStr);
          setSelectedBatch('');
          void fetchHistory(dateStr ? { date: dateStr } : undefined);
        }}
      />

      <Modal
        open={batchPickerOpen}
        onClose={() => setBatchPickerOpen(false)}
        compactHeader
        icon={<History className="h-4 w-4 shrink-0 text-accent" />}
        title={selectedDate ? `Lotes del ${selectedDate}` : 'Seleccionar Lote Binance P2P'}
        maxWidthClass="max-w-sm"
      >
        <div className="max-h-72 space-y-1.5 overflow-y-auto pr-0.5">
          {batches.map((b) => {
            const active = b.batch_id === activeBatchInfo?.batch_id;
            return (
              <button
                key={b.batch_id}
                type="button"
                onClick={() => {
                  setBatchPickerOpen(false);
                  void fetchHistory({
                    batchId: b.batch_id,
                    ...(selectedDate ? { date: selectedDate } : {}),
                  });
                }}
                className={`flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-2 rounded-md border px-3.5 py-2 text-left text-xs font-bold transition ${
                  active
                    ? 'selected-subtle shadow-2xs'
                    : 'border-subtle bg-card-elevated text-primary hover:border-accent-subtle hover:bg-accent-soft'
                }`}
              >
                <span className="tabular-nums">{b.new_timestamp || b.batch_id.slice(0, 8)}</span>
                {active && <Check className="h-4 w-4 shrink-0" />}
              </button>
            );
          })}
          {batches.length === 0 && (
            <p className="py-6 text-center text-xs text-muted">No hay lotes para la fecha seleccionada</p>
          )}
        </div>
      </Modal>
    </Modal>
  );
}
