import { formatNumberEsCL, type CountryCode, type QuoteResult } from '@wcambios/domain';
import { Copy } from 'lucide-react';

interface QuoteDetailsCardProps {
  quote: QuoteResult;
  onCopy: (text: string, label: string) => void;
}

const DEST_DISPLAY_NAMES: Partial<Record<CountryCode, string>> = {
  CL: 'Chile',
  VE: 'Venezuela',
  CO: 'Colombia',
  PE: 'Perú',
  AR: 'Argentina',
  EC: 'Ecuador',
  US: 'EEUU',
  PA: 'Panamá',
  ES: 'España',
};

function formatDestDisplayName(destCode: CountryCode, destName: string): string {
  return DEST_DISPLAY_NAMES[destCode] || destName;
}

interface DetailBadgeProps {
  label: string;
  value: string;
  subtext?: string;
  accent?: boolean;
  onClick: () => void;
}

function DetailBadge({ label, value, subtext, accent = false, onClick }: DetailBadgeProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={`Tocar para copiar ${label.toLowerCase()}`}
      className="flex w-full cursor-pointer items-start justify-between gap-2 rounded-lg bg-blue-500/10 px-2 py-1.5 text-left transition hover:bg-blue-500/18 active:scale-[0.99] dark:bg-blue-500/15 dark:hover:bg-blue-500/25 sm:px-2.5"
    >
      <div className="min-w-0 flex-1">
        <div className="text-[10px] font-semibold uppercase tracking-normal text-muted">{label}</div>
        <div className={`text-xs font-extrabold tabular-nums sm:text-sm ${accent ? 'text-accent' : 'text-primary'}`}>
          {value}
        </div>
        {subtext && <div className="truncate text-[10px] font-medium text-muted">{subtext}</div>}
      </div>
      <Copy className="mt-0.5 h-3 w-3 shrink-0 text-accent/80" />
    </button>
  );
}

/** Tarjeta 5: Datos importantes de tasa, mínimo, precios del dólar y bancos operativos. */
export function QuoteDetailsCard({ quote, onCopy }: QuoteDetailsCardProps) {
  const countryLabel = formatDestDisplayName(quote.destCode, quote.destName);
  const rateFormatted = formatNumberEsCL(quote.rate, 2, 10);

  const isVe = quote.calcRegime === 'VE_DUAL';
  const isAr = quote.destCode === 'AR';
  const isSingleDollar = !isVe && !isAr && quote.calcRegime === 'STANDARD_FIAT' && quote.parallelDollar > 1;

  const dollarItems: { label: string; value: string; copyText: string; toast: string }[] = [];

  if (isVe) {
    const par = formatNumberEsCL(quote.parallelDollar, 2, 2);
    const eur = formatNumberEsCL(quote.euroDollar, 2, 2);
    const ofi = formatNumberEsCL(quote.officialDollar, 2, 2);
    dollarItems.push({
      label: 'Dólar Paralelo',
      value: `${par} ${quote.destCurrencyLabel}`,
      copyText: `Precio dólar Paralelo en Venezuela:\n${par} ${quote.destCurrencyLabel}`,
      toast: '¡Dólar Paralelo copiado!',
    });
    if (quote.euroDollar > 0) {
      dollarItems.push({
        label: 'Dólar Euro',
        value: `${eur} ${quote.destCurrencyLabel}`,
        copyText: `Precio dólar Euro en Venezuela:\n${eur} ${quote.destCurrencyLabel}`,
        toast: '¡Dólar Euro copiado!',
      });
    }
    dollarItems.push({
      label: 'Dólar Oficial (BCV)',
      value: `${ofi} ${quote.destCurrencyLabel}`,
      copyText: `Precio dólar oficial en Venezuela:\n${ofi} ${quote.destCurrencyLabel}`,
      toast: '¡Dólar BCV copiado!',
    });
  } else if (isAr) {
    const blue = formatNumberEsCL(quote.parallelDollar, 2, 2);
    const ofi = formatNumberEsCL(quote.officialDollar, 2, 2);
    dollarItems.push({
      label: 'Dólar Blue',
      value: `${blue} ${quote.destCurrencyLabel}`,
      copyText: `Precio dólar Blue en Argentina:\n${blue} ${quote.destCurrencyLabel}`,
      toast: '¡Dólar Blue copiado!',
    });
    if (quote.officialDollar > 0) {
      dollarItems.push({
        label: 'Dólar Oficial',
        value: `${ofi} ${quote.destCurrencyLabel}`,
        copyText: `Precio dólar oficial en Argentina:\n${ofi} ${quote.destCurrencyLabel}`,
        toast: '¡Dólar Oficial copiado!',
      });
    }
  } else if (isSingleDollar) {
    const ofi = formatNumberEsCL(quote.parallelDollar, 2, 2);
    dollarItems.push({
      label: `Dólar Oficial en ${countryLabel}`,
      value: `${ofi} ${quote.destCurrencyLabel}`,
      copyText: `Precio dólar oficial en ${countryLabel}:\n${ofi} ${quote.destCurrencyLabel}`,
      toast: '¡Precio dólar copiado!',
    });
  }

  const dollarGridClass =
    dollarItems.length >= 3 ? 'grid-cols-1 sm:grid-cols-3' : dollarItems.length === 2 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1';

  return (
    <div className="space-y-2 rounded-xl border border-subtle bg-input/70 p-2 text-xs sm:p-3">
      <div className="flex items-center gap-1 px-0.5 text-[10px] font-bold uppercase tracking-wide text-muted">
        <span aria-hidden="true" className="text-xs leading-none sm:hidden">📌</span>
        <span>DETALLES DE TASAS</span>
      </div>

      <div className="grid grid-cols-2 gap-1.5 sm:gap-2">
        <DetailBadge
          label="Tasa Aplicada"
          value={rateFormatted}
          subtext={quote.rateUnitLabel}
          accent
          onClick={() =>
            onCopy(`Tasa de cambio (${quote.rateUnitLabel}):\n${rateFormatted}`, '¡Tasa copiada!')
          }
        />
        <DetailBadge
          label="Monto mínimo"
          value={quote.minAmountLabel}
          onClick={() =>
            onCopy(`Monto mínimo de envío:\n${quote.minAmountLabel}`, '¡Monto mínimo copiado!')
          }
        />
      </div>

      {dollarItems.length > 0 && (
        <div className={`grid gap-1.5 sm:gap-2 ${dollarGridClass}`}>
          {dollarItems.map((item) => (
            <DetailBadge
              key={item.label}
              label={item.label}
              value={item.value}
              onClick={() => onCopy(item.copyText, item.toast)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
