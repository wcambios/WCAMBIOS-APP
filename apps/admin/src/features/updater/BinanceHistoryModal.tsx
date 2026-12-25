import {
  ALL_COUNTRY_ORDER,
  COUNTRIES,
  parseChileDateTimeSeconds,
  type CountryCode,
} from '@wcambios/domain';
import { Button, Input, Modal, Spinner } from '@wcambios/ui';
import { Calendar, Check, ChevronDown, History, LayoutGrid, Table2, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { adminApi } from '../../services/adminApi.ts';
import type { P2PHistoryBatchInfo, P2PHistoryRow } from '../../types/admin.ts';
import { BinanceHistoryCardsView } from './BinanceHistoryCardItem.tsx';
import { BinanceHistoryTableView } from './BinanceHistoryTableView.tsx';
import { HistoryDatePickerModal } from './HistoryDatePickerModal.tsx';

type HistoryViewMode = 'cards' | 'table';
const VIEW_MODE_STORAGE_KEY = 'wcambios_p2p_history_view_mode';

function loadSavedViewMode(): HistoryViewMode {
  try {
    const saved = localStorage.getItem(VIEW_MODE_STORAGE_KEY);
    if (saved === 'table' || saved === 'cards') return saved;
  } catch {
    // ignorar errores de almacenamiento
  }
  return 'cards';
}

interface BinanceHistoryModalProps {
  open: boolean;
  onClose: () => void;
  refreshVersion?: number;
}

export function BinanceHistoryModal({
  open,
  onClose,
  refreshVersion = 0,
}: BinanceHistoryModalProps) {
  const [history, setHistory] = useState<P2PHistoryRow[]>([]);
  const [batches, setBatches] = useState<P2PHistoryBatchInfo[]>([]);
  const [availableDates, setAvailableDates] = useState<string[]>([]);
  const [selectedBatch, setSelectedBatch] = useState('');
  const [selectedDate, setSelectedDate] = useState('');
  const [rangeStart, setRangeStart] = useState('');
  const [rangeEnd, setRangeEnd] = useState('');
  const [lastSyncAt, setLastSyncAt] = useState('');
  const [countryFilter, setCountryFilter] = useState('');
  const [loading, setLoading] = useState(false);
  const [viewMode, setViewMode] = useState<HistoryViewMode>(() => loadSavedViewMode());
  const [selectedRowId, setSelectedRowId] = useState<number | null>(null);

  const [calendarOpen, setCalendarOpen] = useState(false);
  const [batchPickerOpen, setBatchPickerOpen] = useState(false);

  const toggleViewMode = () => {
    setViewMode((prev) => {
      const next: HistoryViewMode = prev === 'cards' ? 'table' : 'cards';
      try {
        localStorage.setItem(VIEW_MODE_STORAGE_KEY, next);
      } catch {
        // ignorar
      }
      return next;
    });
  };

  const fetchHistory = async (params?: {
    batchId?: string;
    date?: string;
    startDate?: string;
    endDate?: string;
    mode?: HistoryViewMode;
  }) => {
    setLoading(true);
    try {
      const effectiveMode = params?.mode ?? viewMode;
      const res = await adminApi.getBinanceHistory({
        batchId: params?.batchId,
        date: params?.date,
        startDate: params?.startDate,
        endDate: params?.endDate,
        mode: effectiveMode,
      });
      setHistory(res.history);
      setBatches(res.batches || []);
      setAvailableDates(res.availableDates || []);
      setLastSyncAt(res.lastSyncAt || res.history[0]?.new_timestamp || '');
      if (params?.batchId) {
        setSelectedBatch(params.batchId);
      } else if (effectiveMode === 'cards' && res.history[0]?.batch_id) {
        setSelectedBatch(res.history[0].batch_id);
      } else if (effectiveMode === 'cards') {
        setSelectedBatch(res.batches[0]?.batch_id || '');
      } else {
        setSelectedBatch('');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    void fetchHistory({
      ...(selectedBatch ? { batchId: selectedBatch } : {}),
      ...(selectedDate ? { date: selectedDate } : {}),
      ...(rangeStart && rangeEnd ? { startDate: rangeStart, endDate: rangeEnd } : {}),
      mode: viewMode,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, refreshVersion, viewMode]);

  const activeBatchInfo = useMemo(
    () => batches.find((b) => b.batch_id === selectedBatch) || null,
    [batches, selectedBatch],
  );

  const sortedFiltered = useMemo(() => {
    const rank = new Map<string, number>(ALL_COUNTRY_ORDER.map((c, idx) => [c, idx]));
    const q = countryFilter.trim().toLowerCase();
    return [...history]
      .sort((a, b) => {
        if (viewMode === 'table') {
          // Priorizar la fecha real de new_timestamp para lotes importados que compartan el mismo created_at
          const aTs = parseChileDateTimeSeconds(a.new_timestamp) ?? a.created_at ?? 0;
          const bTs = parseChileDateTimeSeconds(b.new_timestamp) ?? b.created_at ?? 0;
          if (aTs !== bTs) return aTs - bTs;
        }
        return (rank.get(a.country_code) ?? 99) - (rank.get(b.country_code) ?? 99);
      })
      .filter((row) => {
        if (!q) return true;
        const name = COUNTRIES[row.country_code as CountryCode]?.name || row.country_code;
        return name.toLowerCase().includes(q) || row.country_code.toLowerCase().includes(q);
      });
  }, [history, countryFilter, viewMode]);

  const hasDateFilter = Boolean(selectedDate || (rangeStart && rangeEnd));
  const dateButtonLabel =
    rangeStart && rangeEnd
      ? `${rangeStart}-${rangeEnd}`
      : selectedDate || 'Fecha';

  const clearDateFilter = () => {
    setSelectedDate('');
    setRangeStart('');
    setRangeEnd('');
    setSelectedBatch('');
    void fetchHistory({ mode: viewMode });
  };

  const toggleSelectRow = useCallback((id: number) => {
    setSelectedRowId((prev) => (prev === id ? null : id));
  }, []);

  const emptyMessage =
    rangeStart && rangeEnd
      ? `Sin registros entre ${rangeStart} y ${rangeEnd}`
      : selectedDate
        ? `Sin registros el ${selectedDate}`
        : 'Sin registros para mostrar';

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
          <Button
            variant="secondary"
            onClick={toggleViewMode}
            title={viewMode === 'table' ? 'Cambiar a vista de Tarjetas' : 'Cambiar a vista de Tabla'}
            className="shrink-0 whitespace-nowrap px-2.5 text-xs"
          >
            {viewMode === 'table' ? (
              <>
                <LayoutGrid className="h-3.5 w-3.5 text-accent" />
                <span>Tarjetas</span>
              </>
            ) : (
              <>
                <Table2 className="h-3.5 w-3.5 text-accent" />
                <span>Tabla</span>
              </>
            )}
          </Button>
        </div>

        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 sm:gap-2">
          {/* Calendario con botón X para limpiar filtro (50% en móvil, 1/3 en PC) */}
          <div
            className={`flex min-h-[36px] min-w-0 items-center overflow-hidden rounded-md border shadow-btn transition ${
              hasDateFilter
                ? 'selected-subtle'
                : 'border-control bg-button-secondary text-primary hover:border-accent-subtle hover:bg-accent-soft'
            }`}
          >
            <button
              type="button"
              onClick={() => setCalendarOpen(true)}
              title="Filtrar por fecha o rango en calendario"
              className="flex h-full min-w-0 flex-1 cursor-pointer items-center gap-1 px-2 text-left text-[11px] font-bold sm:px-2.5 sm:text-xs"
            >
              <Calendar className="h-3.5 w-3.5 shrink-0 text-accent" />
              <span className="truncate tabular-nums">{dateButtonLabel}</span>
            </button>
            {hasDateFilter && (
              <button
                type="button"
                onClick={clearDateFilter}
                aria-label="Borrar filtro de fecha"
                title="Borrar filtro de fecha"
                className="flex h-full shrink-0 cursor-pointer items-center justify-center px-1.5 text-muted transition hover:bg-black/10 hover:text-primary dark:hover:bg-white/10"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setBatchPickerOpen(true)}
            disabled={batches.length === 0}
            className="flex min-h-[36px] min-w-0 cursor-pointer items-center justify-between gap-1.5 rounded-md border border-control bg-button-secondary px-2.5 text-left text-xs font-bold text-primary shadow-btn transition hover:border-accent-subtle hover:bg-accent-soft disabled:cursor-not-allowed disabled:opacity-50 sm:px-3"
          >
            <span className="truncate tabular-nums">
              {activeBatchInfo
                ? `Lote: ${activeBatchInfo.new_timestamp || activeBatchInfo.batch_id.slice(0, 8)}`
                : viewMode === 'table'
                  ? 'Todos los lotes'
                  : selectedDate
                    ? `Sin lotes el ${selectedDate}`
                    : 'Sin lotes'}
            </span>
            <ChevronDown className="h-4 w-4 shrink-0 text-muted" />
          </button>

          <div className="col-span-2 sm:col-span-1">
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
      </div>

      <div
        className={`min-h-0 flex-1 pt-1.5 sm:pt-2 ${
          viewMode === 'table' ? 'flex flex-col overflow-hidden' : 'overflow-y-auto overscroll-contain pr-0.5'
        }`}
      >
        {loading ? (
          <Spinner label="Cargando historial Binance P2P..." />
        ) : viewMode === 'table' ? (
          <BinanceHistoryTableView
            rows={sortedFiltered}
            selectedId={selectedRowId}
            onSelectRow={toggleSelectRow}
            emptyMessage={emptyMessage}
          />
        ) : (
          <BinanceHistoryCardsView
            rows={sortedFiltered}
            selectedId={selectedRowId}
            onSelectRow={toggleSelectRow}
            emptyMessage={emptyMessage}
          />
        )}
      </div>

      <HistoryDatePickerModal
        open={calendarOpen}
        onClose={() => setCalendarOpen(false)}
        selectedDate={selectedDate}
        rangeStart={rangeStart}
        rangeEnd={rangeEnd}
        availableDates={availableDates}
        onSelectDate={(dateStr) => {
          setSelectedDate(dateStr);
          setRangeStart('');
          setRangeEnd('');
          setSelectedBatch('');
          void fetchHistory(dateStr ? { date: dateStr, mode: viewMode } : { mode: viewMode });
        }}
        onSelectRange={(start, end) => {
          setSelectedDate('');
          setRangeStart(start);
          setRangeEnd(end);
          setSelectedBatch('');
          void fetchHistory(
            start && end ? { startDate: start, endDate: end, mode: viewMode } : { mode: viewMode },
          );
        }}
      />

      <Modal
        open={batchPickerOpen}
        onClose={() => setBatchPickerOpen(false)}
        compactHeader
        icon={<History className="h-4 w-4 shrink-0 text-accent" />}
        title={
          rangeStart && rangeEnd
            ? `Lotes del ${rangeStart} al ${rangeEnd}`
            : selectedDate
              ? `Lotes del ${selectedDate}`
              : 'Seleccionar Lote Binance P2P'
        }
        maxWidthClass="max-w-sm"
      >
        <div className="max-h-72 space-y-1.5 overflow-y-auto pr-0.5">
          {viewMode === 'table' && (
            <button
              type="button"
              onClick={() => {
                setBatchPickerOpen(false);
                setSelectedBatch('');
                void fetchHistory({
                  ...(selectedDate ? { date: selectedDate } : {}),
                  ...(rangeStart && rangeEnd ? { startDate: rangeStart, endDate: rangeEnd } : {}),
                  mode: 'table',
                });
              }}
              className={`flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-2 rounded-md border px-3.5 py-2 text-left text-xs font-bold transition ${
                !selectedBatch
                  ? 'selected-subtle shadow-2xs'
                  : 'border-subtle bg-card-elevated text-primary hover:border-accent-subtle hover:bg-accent-soft'
              }`}
            >
              <span>Todos los lotes</span>
              {!selectedBatch && <Check className="h-4 w-4 shrink-0" />}
            </button>
          )}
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
                    ...(rangeStart && rangeEnd ? { startDate: rangeStart, endDate: rangeEnd } : {}),
                    mode: viewMode,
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
