import { formatNumberEsCL, type DollarRateType } from '@wcambios/domain';

interface ExchangeRateSelectorProps {
  value: DollarRateType;
  onChange: (next: DollarRateType) => void;
  parallelDollar: number;
  euroDollar: number;
  officialDollar: number;
}

export function ExchangeRateSelector({
  value,
  onChange,
  parallelDollar,
  euroDollar,
  officialDollar,
}: ExchangeRateSelectorProps) {
  const options: Array<{
    type: DollarRateType;
    label: string;
    amount: number;
    disabled?: boolean;
  }> = [
    { type: 'PARALLEL', label: 'Dólar Paralelo', amount: parallelDollar },
    { type: 'EURO', label: 'Dólar Euro', amount: euroDollar, disabled: euroDollar <= 0 },
    { type: 'OFFICIAL', label: 'Dólar BCV', amount: officialDollar },
  ];

  return (
    <div className="space-y-1.5">
      <label className="block text-xs font-semibold uppercase tracking-normal text-muted">TIPO DE CAMBIO</label>
      <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-input p-1">
        {options.map((opt) => {
          const active = value === opt.type;
          return (
            <button
              key={opt.type}
              type="button"
              disabled={opt.disabled}
              onClick={() => {
                (document.activeElement as HTMLElement | null)?.blur?.();
                onChange(opt.type);
              }}
              className={`flex min-h-[46px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg border px-1.5 py-1 text-center transition disabled:cursor-not-allowed disabled:opacity-45 ${
                active
                  ? 'selected-subtle shadow-2xs'
                  : 'border-transparent text-muted hover:bg-card hover:text-primary'
              }`}
            >
              <span className="text-[11px] leading-tight font-bold sm:text-xs">{opt.label}</span>
              <span className="text-[11px] leading-tight font-extrabold tabular-nums sm:text-xs">
                ({opt.amount > 0 ? formatNumberEsCL(opt.amount, 2, 2) : '-'})
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
