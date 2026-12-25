import { Button, Modal } from '@wcambios/ui';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

interface HistoryDatePickerModalProps {
  open: boolean;
  onClose: () => void;
  selectedDate: string; // Formato DD/MM/YYYY o '' para todas
  rangeStart?: string;
  rangeEnd?: string;
  availableDates: string[];
  onSelectDate: (date: string) => void;
  onSelectRange?: (startDate: string, endDate: string) => void;
}

const MONTH_NAMES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

const WEEKDAYS = ['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do'];

function formatDateKey(year: number, month: number, day: number): string {
  return `${String(day).padStart(2, '0')}/${String(month + 1).padStart(2, '0')}/${year}`;
}

function parseDateKey(dateStr: string): { year: number; month: number; day: number } | null {
  const parts = dateStr.split('/');
  if (parts.length !== 3) return null;
  const day = Number(parts[0]);
  const month = Number(parts[1]) - 1;
  const year = Number(parts[2]);
  if (!Number.isInteger(day) || !Number.isInteger(month) || !Number.isInteger(year)) return null;
  return { year, month, day };
}

function toComparableNum(dateStr: string): number {
  const p = parseDateKey(dateStr);
  if (!p) return 0;
  return p.year * 10000 + (p.month + 1) * 100 + p.day;
}

export function HistoryDatePickerModal({
  open,
  onClose,
  selectedDate,
  rangeStart = '',
  rangeEnd = '',
  availableDates,
  onSelectDate,
  onSelectRange,
}: HistoryDatePickerModalProps) {
  const todayStr = useMemo(() => {
    const now = new Date();
    return formatDateKey(now.getFullYear(), now.getMonth(), now.getDate());
  }, []);

  const [viewYear, setViewYear] = useState(() => new Date().getFullYear());
  const [viewMonth, setViewMonth] = useState(() => new Date().getMonth());
  const [draftStart, setDraftStart] = useState('');
  const [draftEnd, setDraftEnd] = useState('');

  useEffect(() => {
    if (!open) return;
    const initStart = rangeStart || selectedDate || '';
    const initEnd = rangeEnd || '';
    setDraftStart(initStart);
    setDraftEnd(initEnd);
    const parsed = parseDateKey(initStart) || parseDateKey(availableDates[0] || '') || null;
    if (parsed) {
      setViewYear(parsed.year);
      setViewMonth(parsed.month);
    }
  }, [open, selectedDate, rangeStart, rangeEnd, availableDates]);

  const availableSet = useMemo(() => new Set(availableDates), [availableDates]);

  const cells = useMemo(() => {
    const firstDayOfMonth = new Date(viewYear, viewMonth, 1);
    const startOffset = (firstDayOfMonth.getDay() + 6) % 7; // Lunes = 0
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const list: Array<{ day: number | null; dateStr: string }> = [];
    for (let i = 0; i < startOffset; i += 1) {
      list.push({ day: null, dateStr: '' });
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      list.push({ day: d, dateStr: formatDateKey(viewYear, viewMonth, d) });
    }
    return list;
  }, [viewYear, viewMonth]);

  const shiftMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  const handleDayClick = (dateStr: string) => {
    if (!onSelectRange) {
      onSelectDate(dateStr);
      onClose();
      return;
    }
    if (!draftStart || (draftStart && draftEnd)) {
      setDraftStart(dateStr);
      setDraftEnd('');
      return;
    }
    if (toComparableNum(dateStr) < toComparableNum(draftStart)) {
      setDraftEnd(draftStart);
      setDraftStart(dateStr);
    } else if (dateStr === draftStart) {
      setDraftEnd('');
    } else {
      setDraftEnd(dateStr);
    }
  };

  const handleApply = () => {
    if (onSelectRange && draftStart && draftEnd) {
      onSelectRange(draftStart, draftEnd);
    } else {
      onSelectDate(draftStart);
    }
    onClose();
  };

  const startNum = draftStart ? toComparableNum(draftStart) : 0;
  const endNum = draftEnd ? toComparableNum(draftEnd) : 0;

  return (
    <Modal
      open={open}
      onClose={onClose}
      compactHeader
      icon={<Calendar className="h-4 w-4 shrink-0 text-accent" />}
      title={onSelectRange ? 'Fecha o Rango en Calendario' : 'Seleccionar Fecha en Calendario'}
      maxWidthClass="max-w-sm"
      footer={
        <div className="flex items-center justify-between gap-2">
          <Button
            variant="secondary"
            onClick={() => {
              if (onSelectRange) onSelectRange('', '');
              else onSelectDate('');
              onClose();
            }}
            className="min-h-[36px] flex-1 text-xs"
          >
            Todas
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              onSelectDate(todayStr);
              onClose();
            }}
            className="min-h-[36px] flex-1 text-xs"
          >
            Hoy
          </Button>
          {onSelectRange && (
            <Button variant="primary" onClick={handleApply} className="min-h-[36px] flex-1 text-xs">
              Aplicar
            </Button>
          )}
        </div>
      }
    >
      <div className="space-y-3">
        {onSelectRange && (
          <div className="grid grid-cols-2 gap-1.5 rounded-md border border-subtle bg-input px-2.5 py-1.5 text-[11px] tabular-nums">
            <div>
              <span className="text-muted">Desde: </span>
              <strong className="text-primary">{draftStart || '—'}</strong>
            </div>
            <div className="text-right">
              <span className="text-muted">Hasta: </span>
              <strong className="text-primary">{draftEnd || (draftStart ? 'mismo día' : '—')}</strong>
            </div>
          </div>
        )}

        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            aria-label="Mes anterior"
            className="inline-flex min-h-[36px] min-w-[36px] cursor-pointer items-center justify-center rounded-md border border-control bg-button-secondary text-primary shadow-btn transition hover:border-accent-subtle hover:bg-accent-soft"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="text-sm font-extrabold text-primary">
            {MONTH_NAMES[viewMonth]} {viewYear}
          </span>
          <button
            type="button"
            onClick={() => shiftMonth(1)}
            aria-label="Mes siguiente"
            className="inline-flex min-h-[36px] min-w-[36px] cursor-pointer items-center justify-center rounded-md border border-control bg-button-secondary text-primary shadow-btn transition hover:border-accent-subtle hover:bg-accent-soft"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold text-muted">
          {WEEKDAYS.map((wd) => (
            <div key={wd} className="py-1">
              {wd}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1">
          {cells.map((c, idx) => {
            if (!c.day) {
              return <div key={`empty-${idx}`} className="h-10" />;
            }
            const cNum = toComparableNum(c.dateStr);
            const hasBatches = availableSet.has(c.dateStr);
            const isEdge = c.dateStr === draftStart || c.dateStr === draftEnd;
            const inRange = startNum > 0 && endNum > 0 && cNum > startNum && cNum < endNum;
            const isToday = todayStr === c.dateStr;
            return (
              <button
                key={c.dateStr}
                type="button"
                onClick={() => handleDayClick(c.dateStr)}
                className={`relative flex h-10 cursor-pointer flex-col items-center justify-center rounded-md border text-xs font-bold tabular-nums transition ${
                  isEdge
                    ? 'selected-subtle shadow-2xs'
                    : inRange
                      ? 'border-accent-subtle/50 bg-accent-soft/60 text-accent'
                      : hasBatches
                        ? 'border-subtle bg-card-elevated text-primary hover:border-accent-subtle hover:bg-accent-soft'
                        : 'border-transparent text-muted hover:bg-card-elevated hover:text-primary'
                } ${isToday && !isEdge ? 'ring-1 ring-blue-500/50' : ''}`}
              >
                <span>{c.day}</span>
                {hasBatches && (
                  <span
                    className={`mt-0.5 h-1.5 w-1.5 rounded-full ${isEdge ? 'bg-blue-500' : 'bg-accent'}`}
                  />
                )}
              </button>
            );
          })}
        </div>

        <div className="flex flex-col items-center gap-0.5 text-center text-[11px] text-muted">
          <div className="flex items-center gap-1.5">
            <span className="inline-block h-2 w-2 rounded-full bg-accent" />
            <span>Días con corridas de Binance P2P registradas</span>
          </div>
          {onSelectRange && (
            <span className="text-[10px] opacity-85">
              Toca 1 día para filtrar esa fecha o 2 días para un rango (incluso entre meses).
            </span>
          )}
        </div>
      </div>
    </Modal>
  );
}
