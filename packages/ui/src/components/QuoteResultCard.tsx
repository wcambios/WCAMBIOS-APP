import { buildQuoteWhatsAppMessage, formatNumberEsCL, type QuoteResult } from '@wcambios/domain';
import { Copy, MessageCircle, ArrowRightLeft } from 'lucide-react';
import { Button } from './Button.tsx';

interface QuoteResultCardProps {
  quote: QuoteResult;
  useOfficialDollar: boolean;
  onToggleOfficial: (official: boolean) => void;
  onCopy?: (text: string, label: string) => void;
  onShareWhatsApp?: (message: string) => void;
}

export function QuoteResultCard({
  quote,
  useOfficialDollar,
  onToggleOfficial,
  onCopy,
  onShareWhatsApp,
}: QuoteResultCardProps) {
  const active = useOfficialDollar && quote.official ? quote.official : quote.parallel;
  const whatsappText = buildQuoteWhatsAppMessage(quote, useOfficialDollar);

  return (
    <div className="space-y-4 rounded-2xl border border-subtle bg-card p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-subtle pb-3">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">Tasa Aplicada</span>
          <div className="flex items-baseline gap-1.5">
            <span className="text-xl font-extrabold tabular-nums text-accent">
              {formatNumberEsCL(quote.rate, 2, 6)}
            </span>
            <span className="text-xs font-medium text-muted">{quote.rateUnitLabel}</span>
          </div>
        </div>
        <div className="rounded-xl bg-card-elevated px-3 py-1.5 text-right">
          <div className="text-[10px] font-semibold uppercase text-muted">Monto mínimo</div>
          <div className="text-xs font-bold tabular-nums text-primary">{quote.minAmountLabel}</div>
        </div>
      </div>

      {quote.hasOfficialToggle && (
        <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-input p-1">
          <button
            type="button"
            onClick={() => onToggleOfficial(false)}
            className={`min-h-[42px] rounded-lg px-3 text-xs font-bold transition ${
              !useOfficialDollar ? 'bg-card text-emerald-500 shadow-xs' : 'text-muted hover:text-primary'
            }`}
          >
            Dólar Paralelo ({formatNumberEsCL(quote.parallelDollar, 2, 2)})
          </button>
          <button
            type="button"
            onClick={() => onToggleOfficial(true)}
            className={`min-h-[42px] rounded-lg px-3 text-xs font-bold transition ${
              useOfficialDollar ? 'bg-card text-sky-500 shadow-xs' : 'text-muted hover:text-primary'
            }`}
          >
            Dólar BCV ({formatNumberEsCL(quote.officialDollar, 2, 2)})
          </button>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-subtle bg-card-elevated/60 p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">Cliente Envía</div>
          <div className="mt-1 text-2xl font-extrabold tabular-nums text-primary">
            {formatNumberEsCL(active.amountToPay, 2, 2)}{' '}
            <span className="text-sm font-bold text-muted">{quote.originCurrencyCode}</span>
          </div>
        </div>

        <div className="rounded-xl border border-emerald-500/30 bg-accent-soft p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-accent">Recibe en Destino</div>
          <div className="mt-1 text-2xl font-extrabold tabular-nums text-primary">
            {formatNumberEsCL(active.amountReceived, 2, 2)}{' '}
            <span className="text-sm font-bold text-accent">{quote.destCurrencyCode}</span>
          </div>
          {quote.calcRegime !== 'USD_INVERTED' && active.eqUsdParallel > 0 && (
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs font-semibold tabular-nums text-muted">
              <span>≈ {formatNumberEsCL(active.eqUsdParallel, 2, 2)} USD (Ref)</span>
              {quote.calcRegime === 'VE_DUAL' && active.eqUsdOfficial > 0 && (
                <span>≈ {formatNumberEsCL(active.eqUsdOfficial, 2, 2)} USD (BCV)</span>
              )}
            </div>
          )}
        </div>
      </div>

      {quote.calcRegime === 'VE_DUAL' && (
        <div className="rounded-xl border border-subtle bg-input/70 p-3.5 text-xs">
          <div className="mb-1.5 flex items-center gap-1.5 font-bold text-primary">
            <ArrowRightLeft className="h-3.5 w-3.5 text-amber-500" />
            <span>Pago Móvil / Interbancario (0,3%)</span>
          </div>
          {quote.mode === 'SEND_ORIGIN' ? (
            <div className="flex flex-wrap items-center justify-between gap-2 text-muted">
              <span>Recibe neto (-0,3%):</span>
              <span className="text-sm font-bold tabular-nums text-primary">
                {formatNumberEsCL(active.amountReceivedPagoMovil, 2, 2)} Bs
                {active.eqUsdParallelPagoMovil > 0 && ` (≈ ${formatNumberEsCL(active.eqUsdParallelPagoMovil, 2, 2)} USD)`}
              </span>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 text-muted">
              <span>Monto exacto pagando comisión (+0,3%):</span>
              <span className="text-sm font-bold tabular-nums text-primary">
                {formatNumberEsCL(active.amountToPayPagoMovilMessage, 2, 2)} {quote.originCurrencyCode}
              </span>
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {onCopy && (
          <Button variant="secondary" onClick={() => onCopy(whatsappText, 'Cotización copiada')}>
            <Copy className="h-4 w-4" />
            Copiar Cotización
          </Button>
        )}
        <Button
          variant="whatsapp"
          onClick={() => {
            if (onShareWhatsApp) {
              onShareWhatsApp(whatsappText);
            } else {
              window.open(`https://wa.me/?text=${encodeURIComponent(whatsappText)}`, '_blank', 'noopener,noreferrer');
            }
          }}
        >
          <MessageCircle className="h-4 w-4" />
          Enviar por WhatsApp
        </Button>
      </div>
    </div>
  );
}
