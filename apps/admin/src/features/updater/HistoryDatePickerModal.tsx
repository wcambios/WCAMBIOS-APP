import { Button, Modal } from '@wcambios/ui';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

interface HistoryDatePickerModalProps {
  open: boolean;
  onClose: () => void;
  selectedDate: string; // Formato DD/MM/YYYY o '' para todas
  availableDates: string[];
  onSelectDate: (date: string) => void;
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

export function HistoryDatePickerModal({
  open,
  onClose,
  selectedDate,
  availableDates,
  onSelectDate,
}: HistoryDatePickerModalProps) {
  const todayStr = useMemo(() => {
    const now = new Date();
    return formatDateKey(now.getFullYear(), now.getMonth(), now.getDate());
  }, []);

  const [viewYear, setViewYear] = useState(() => new Date().getFullYear());
  const [viewMonth, setViewMonth] = useState(() => new Date().getMonth());

  useEffect(() => {
    if (!open) return;
    const parsed = parseDateKey(selectedDate) || parseDateKey(availableDates[0] || '') || null;
    if (parsed) {
      setViewYear(parsed.year);
      setViewMonth(parsed.month);
    }
  }, [open, selectedDate, availableDates]);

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

  return (
    <Modal
      open={open}
      onClose={onClose}
      compactHeader
      icon={<Calendar className="h-4 w-4 shrink-0 text-accent" />}
      title="Seleccionar Fecha en Calendario"
      maxWidthClass="max-w-sm"
      footer={
        <div className="flex items-center justify-between gap-2">
          <Button
            variant="secondary"
            onClick={() => {
              onSelectDate('');
              onClose();
            }}
            className="min-h-[38px] flex-1 text-xs"
          >
            Todas las fechas
          </Button>
          <Button
            variant="primary"
            onClick={() => {
              onSelectDate(todayStr);
              onClose();
            }}
            className="min-h-[38px] flex-1 text-xs"
          >
            Hoy
          </Button>
        </div>
      }
    >
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            aria-label="Mes anterior"
            className="inline-flex min-h-[36px] min-w-[36px] cursor-pointer items-center justify-center rounded-xl border border-control bg-button-secondary text-primary shadow-btn transition hover:border-accent-subtle hover:bg-accent-soft"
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
            className="inline-flex min-h-[36px] min-w-[36px] cursor-pointer items-center justify-center rounded-xl border border-control bg-button-secondary text-primary shadow-btn transition hover:border-accent-subtle hover:bg-accent-soft"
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
            const hasBatches = availableSet.has(c.dateStr);
            const isSelected = selectedDate === c.dateStr;
            const isToday = todayStr === c.dateStr;
            return (
              <button
                key={c.dateStr}
                type="button"
                onClick={() => {
                  onSelectDate(c.dateStr);
                  onClose();
                }}
                className={`relative flex h-10 cursor-pointer flex-col items-center justify-center rounded-xl border text-xs font-bold tabular-nums transition ${
                  isSelected
                    ? 'selected-subtle shadow-2xs'
                    : hasBatches
                      ? 'border-subtle bg-card-elevated text-primary hover:border-accent-subtle hover:bg-accent-soft'
                      : 'border-transparent text-muted hover:bg-card-elevated hover:text-primary'
                } ${isToday && !isSelected ? 'ring-1 ring-blue-500/50' : ''}`}
              >
                <span>{c.day}</span>
                {hasBatches && (
                  <span
                    className={`mt-0.5 h-1.5 w-1.5 rounded-full ${isSelected ? 'bg-blue-500' : 'bg-accent'}`}
                  />
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-center gap-2 text-[11px] text-muted">
          <span className="inline-block h-2 w-2 rounded-full bg-accent" />
          <span>Días con corridas de Binance P2P registradas</span>
        </div>
      </div>
    </Modal>
  );
}
