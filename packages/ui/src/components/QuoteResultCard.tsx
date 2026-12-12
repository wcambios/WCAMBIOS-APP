import {
  COUNTRIES,
  buildQuoteWhatsAppMessage,
  formatNumberEsCL,
  type DollarRateType,
  type QuoteResult,
} from '@wcambios/domain';
import { Copy, MessageCircle } from 'lucide-react';
import { copyToClipboard } from '../utils/clipboard.ts';
import { Button } from './Button.tsx';
import { QuoteDetailsCard } from './quote/QuoteDetailsCard.tsx';

function PaymentsIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="h-4 w-4 shrink-0">
      <path d="M14,13q-1.25,0-2.13-0.88T11,10t0.88-2.13T14,7t2.13,0.88T17,10t-0.88,2.13T14,13ZM7,16q-0.82,0-1.41-0.59T5,14V6Q5,5.18 5.59,4.59T7,4H21q0.83,0 1.41,0.59Q23,5.18 23,6v8q0,0.82-0.59,1.41T21,16H7Zm2-2H19q0-0.83 0.59-1.41T21,12V8q-0.82,0-1.41-0.59T19,6H9Q9,6.82 8.41,7.41Q7.83,8 7,8v4q0.83,0 1.41,0.59Q9,13.18 9,14Zm11,6H3q-0.82,0-1.41-0.59T1,18V7H3V18H20v2ZM7,14V6v8Z" />
    </svg>
  );
}

function MoneyBagIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="h-4 w-4 shrink-0">
      <path d="M8.4,21q-2.28,0-3.84-1.56T3,15.6q0-0.95 0.33-1.85t0.92-1.63L7.8,7.85L5.38,3H18.63L16.2,7.85l3.55,4.28q0.6,0.72 0.93,1.63T21,15.6q0,2.28-1.57,3.84T15.6,21H8.4ZM12,16q-0.82,0-1.41-0.59T10,14t0.59-1.41T12,12t1.41,0.59Q14,13.18 14,14t-0.59,1.41T12,16ZM9.63,7h4.75l1-2H8.63l1,2ZM8.4,19h7.2q1.43,0 2.41-0.99T19,15.6q0-0.6-0.21-1.16T18.2,13.43L14.53,9H9.5L5.8,13.4q-0.38,0.45-0.59,1.03T5,15.6q0,1.42 0.99,2.41T8.4,19Z" />
    </svg>
  );
}

function InfoCircleIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="h-4 w-4 shrink-0">
      <path d="M11,17h2V11H11v6Zm1.71-8.29Q13,8.42 13,8q0-0.43-0.29-0.71T12,7T11.29,7.29T11,8q0,0.42 0.29,0.71T12,9t0.71-0.29ZM12,22q-2.07,0-3.9-0.79q-1.82-0.79-3.17-2.14Q3.58,17.73 2.79,15.9T2,12Q2,9.92 2.79,8.1Q3.58,6.27 4.93,4.93Q6.28,3.57 8.1,2.79Q9.93,2 12,2t3.9,0.79t3.17,2.14q1.35,1.35 2.14,3.17Q22,9.92 22,12t-0.79,3.9t-2.14,3.17q-1.35,1.35-3.17,2.14T12,22Zm0-2q3.35,0 5.68-2.32T20,12T17.68,6.32T12,4T6.33,6.32T4,12t2.33,5.68T12,20Zm0-8Z" />
    </svg>
  );
}

interface QuoteResultCardProps {
  quote: QuoteResult;
  dollarType: DollarRateType;
  onCopy?: (text: string, label: string) => void;
  onShareWhatsApp?: (message: string) => void;
}

interface EquivBadgeProps {
  text: string;
  tone: 'rose' | 'blue';
  onClick: () => void;
}

function EquivBadge({ text, tone, onClick }: EquivBadgeProps) {
  const isRose = tone === 'rose';
  return (
    <button
      type="button"
      onClick={onClick}
      title="Tocar para copiar equivalente"
      className={`flex w-full cursor-pointer items-center justify-between gap-1 rounded-lg px-1.5 py-1 text-left transition active:scale-[0.99] sm:px-2 sm:py-1.5 ${
        isRose
          ? 'bg-rose-500/15 hover:bg-rose-500/25 dark:bg-rose-500/20 dark:hover:bg-rose-500/30'
          : 'bg-blue-500/15 hover:bg-blue-500/25 dark:bg-blue-500/20 dark:hover:bg-blue-500/30'
      }`}
    >
      <span className="truncate text-[10px] font-bold tabular-nums text-primary sm:text-xs">{text}</span>
      <Copy
        className={`h-2.5 w-2.5 shrink-0 sm:h-3 sm:w-3 ${
          isRose ? 'text-rose-600 dark:text-rose-300' : 'text-accent'
        }`}
      />
    </button>
  );
}

interface VeReceiveColumnProps {
  variant: 'pagoMovil' | 'direct';
  amountFormatted: string;
  currencyCode: string;
  eqParallel: number;
  eqEuro: number;
  eqOfficial: number;
  showEuro: boolean;
  onCopy: (text: string, label: string) => void;
}

function VeReceiveColumn({
  variant,
  amountFormatted,
  currencyCode,
  eqParallel,
  eqEuro,
  eqOfficial,
  showEuro,
  onCopy,
}: VeReceiveColumnProps) {
  const isPm = variant === 'pagoMovil';
  const parStr = formatNumberEsCL(eqParallel, 2, 2);
  const eurStr = formatNumberEsCL(eqEuro, 2, 2);
  const ofStr = formatNumberEsCL(eqOfficial, 2, 2);

  return (
    <div
      className={`flex flex-col justify-between space-y-2 rounded-xl border p-2 sm:p-3.5 ${
        isPm ? 'border-rose-500/40 bg-rose-500/8' : 'border-blue-500/40 bg-accent-soft'
      }`}
    >
      <button
        type="button"
        onClick={() => onCopy(amountFormatted, isPm ? '¡Monto Pago Móvil copiado!' : '¡Monto a recibir copiado!')}
        title="Tocar para copiar monto numérico"
        className="w-full cursor-pointer text-left transition active:scale-[0.99]"
      >
        <div
          className={`flex items-center justify-between gap-1 text-[10px] leading-tight font-extrabold uppercase tracking-normal sm:text-[11px] ${
            isPm ? 'text-rose-600 dark:text-rose-400' : 'text-accent'
          }`}
        >
          <div className="flex min-w-0 items-center gap-1">
            <span aria-hidden="true" className="shrink-0 text-xs leading-none sm:hidden">
              💰
            </span>
            <span
              className={`hidden shrink-0 sm:inline-flex ${
                isPm ? 'text-rose-600 dark:text-rose-400' : 'text-accent'
              }`}
            >
              <MoneyBagIcon />
            </span>
            {isPm ? (
              <>
                <span className="sm:hidden">RECIBES (PAGO MÓVIL)</span>
                <span className="hidden sm:inline">RECIBES POR PAGO MÓVIL INTERBANCARIO</span>
              </>
            ) : (
              <>
                <span className="sm:hidden">RECIBES (TRANSFERENCIA)</span>
                <span className="hidden sm:inline">RECIBES POR TRANSFERENCIA DIRECTA</span>
              </>
            )}
          </div>
          <Copy className="h-3 w-3 shrink-0 opacity-80" />
        </div>
        <div
          className={`mt-0.5 text-[9px] leading-tight font-semibold sm:text-[10px] ${
            isPm ? 'text-black dark:text-white' : 'text-accent/80'
          }`}
        >
          {isPm ? 'HACIA CUALQUIER BANCO' : 'BDV / BANESCO / MERCANTIL / PROVINCIAL'}
        </div>
        <div
          className={`mt-1.5 break-words text-sm font-extrabold tabular-nums sm:text-xl ${
            isPm ? 'text-rose-600 dark:text-rose-400' : 'text-accent'
          }`}
        >
          {amountFormatted} <span>{currencyCode}</span>
        </div>
      </button>

      <div className={`space-y-1 border-t pt-1.5 ${isPm ? 'border-rose-500/20' : 'border-blue-500/20'}`}>
        <div className="text-[9px] font-bold uppercase tracking-normal text-muted sm:text-[10px]">
          EQUIVALENTE EN DÓLARES:
        </div>
        <EquivBadge
          tone={isPm ? 'rose' : 'blue'}
          text={`≈ ${parStr} USD (Paralelo)`}
          onClick={() =>
            onCopy(`Equivalente en dólares Paralelo:\n${amountFormatted} BS = ${parStr} $`, '¡Equivalente Paralelo copiado!')
          }
        />
        {showEuro && eqEuro > 0 && (
          <EquivBadge
            tone={isPm ? 'rose' : 'blue'}
            text={`≈ ${eurStr} USD (Euro)`}
            onClick={() =>
              onCopy(`Equivalente en dólares Euro:\n${amountFormatted} BS = ${eurStr} $`, '¡Equivalente Euro copiado!')
            }
          />
        )}
        <EquivBadge
          tone={isPm ? 'rose' : 'blue'}
          text={`≈ ${ofStr} USD (Oficial)`}
          onClick={() =>
            onCopy(`Equivalente en dólares BCV:\n${amountFormatted} BS = ${ofStr} $`, '¡Equivalente BCV copiado!')
          }
        />
      </div>
    </div>
  );
}

/** Sección 2 del cotizador: 5 tarjetas en destino Venezuela y 3 en otros destinos. */
export function QuoteResultCard({
  quote,
  dollarType,
  onCopy,
  onShareWhatsApp,
}: QuoteResultCardProps) {
  const active =
    dollarType === 'EURO' && quote.euro
      ? quote.euro
      : dollarType === 'OFFICIAL' && quote.official
        ? quote.official
        : quote.parallel;

  const whatsappText = buildQuoteWhatsAppMessage(quote, dollarType);
  const banks = quote.operationalBanks || COUNTRIES[quote.destCode]?.operationalBanks || '';

  const payFormatted = formatNumberEsCL(active.amountToPay, 2, 2);
  const directFormatted = formatNumberEsCL(active.amountReceived, 2, 2);
  const pmFormatted = formatNumberEsCL(active.amountReceivedPagoMovil, 2, 2);
  const pmPayMsgFormatted = formatNumberEsCL(active.amountToPayPagoMovilMessage, 2, 2);

  const copyText = (text: string, label: string) => {
    if (onCopy) {
      onCopy(text, label);
    } else {
      void copyToClipboard(text);
    }
  };

  const avisoCopyText =
    `🚨 *\`AVISO PAGO MÓVIL / INTERBANCARIO (0,3%):\`*\n` +
    `Si el destino es Pago Móvil u otros bancos y deseas que reciban los *${directFormatted} Bolívares* completos, debes transferirnos *${pmPayMsgFormatted} ${quote.originCurrencyCode}* para cubrir la comisión del 0,3% cobrada por el banco.`;

  return (
    <div className="space-y-2.5 rounded-2xl surface-card p-[5px] sm:space-y-3.5 sm:p-5">
      {/* Tarjeta 1: Tú envías / pagas */}
      <button
        type="button"
        onClick={() => copyText(payFormatted, '¡Monto a pagar copiado!')}
        title="Tocar para copiar monto numérico"
        className="relative w-full cursor-pointer rounded-xl border border-amber-500/40 bg-amber-500/10 p-2 text-center transition hover:border-amber-500/70 active:scale-[0.99] sm:p-3"
      >
        <div className="flex items-center justify-center gap-1.5 pr-5 pl-5 text-[11px] font-bold uppercase tracking-normal text-amber-600 dark:text-amber-400">
          <span aria-hidden="true" className="text-xs leading-none sm:hidden">
            💸
          </span>
          <span className="hidden sm:inline-flex">
            <PaymentsIcon />
          </span>
          <span>TU ENVÍAS / PAGAS / NOS TRANSFIERES:</span>
        </div>
        <Copy className="absolute top-2 right-2 h-3.5 w-3.5 text-amber-600 opacity-85 dark:text-amber-400 sm:top-2.5 sm:right-2.5" />
        <div className="mt-0.5 text-lg font-extrabold tabular-nums text-primary sm:text-2xl">
          {payFormatted}{' '}
          <span className="text-sm font-extrabold text-amber-600 dark:text-amber-400">{quote.originCurrencyCode}</span>
        </div>
      </button>

      {quote.calcRegime === 'VE_DUAL' ? (
        <>
          {/* Tarjetas 2 y 3 lado a lado: Pago Móvil (izq.) y Transferencia Directa (der.) */}
          <div className="grid grid-cols-2 gap-1.5 sm:gap-3">
            <VeReceiveColumn
              variant="pagoMovil"
              amountFormatted={pmFormatted}
              currencyCode={quote.destCurrencyCode}
              eqParallel={active.eqUsdParallelPagoMovil}
              eqEuro={active.eqUsdEuroPagoMovil}
              eqOfficial={active.eqUsdOfficialPagoMovil}
              showEuro={quote.euroDollar > 0}
              onCopy={copyText}
            />
            <VeReceiveColumn
              variant="direct"
              amountFormatted={directFormatted}
              currencyCode={quote.destCurrencyCode}
              eqParallel={active.eqUsdParallel}
              eqEuro={active.eqUsdEuro}
              eqOfficial={active.eqUsdOfficial}
              showEuro={quote.euroDollar > 0}
              onCopy={copyText}
            />
          </div>

          {/* Tarjeta 4: Aviso Pago Móvil / Interbancario 0,3% */}
          <button
            type="button"
            onClick={() => copyText(avisoCopyText, '¡Aviso Pago Móvil copiado!')}
            title="Tocar para copiar aviso completo"
            className="w-full cursor-pointer rounded-xl border border-subtle bg-input/70 p-2.5 text-left transition hover:border-accent-subtle active:scale-[0.99] sm:p-3.5"
          >
            <div className="flex items-center justify-between gap-2 text-[11px] font-extrabold uppercase tracking-normal text-primary">
              <div className="flex min-w-0 items-center gap-1.5">
                <span aria-hidden="true" className="shrink-0 text-xs leading-none sm:hidden">
                  🚨
                </span>
                <span className="hidden shrink-0 text-accent sm:inline-flex">
                  <InfoCircleIcon />
                </span>
                <span>AVISO PAGO MÓVIL / INTERBANCARIO (0,3%)</span>
              </div>
              <Copy className="h-3.5 w-3.5 shrink-0 text-muted" />
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-primary/90">
              Si el destino es Pago Móvil u otros bancos y deseas que reciban los{' '}
              <strong className="font-extrabold tabular-nums text-primary">{directFormatted} Bolívares</strong>{' '}
              completos, debes transferirnos{' '}
              <strong className="font-extrabold tabular-nums text-primary">
                {pmPayMsgFormatted} {quote.originCurrencyCode}
              </strong>{' '}
              para cubrir la comisión del 0,3% cobrada por el banco.
            </p>
          </button>
        </>
      ) : (
        /* Tarjeta 2 (destinos no Venezuela): bancos dinámicos + monto + equivalentes si aplica */
        <div className="space-y-2 rounded-xl border border-blue-500/40 bg-accent-soft p-2.5 sm:p-3.5">
          <button
            type="button"
            onClick={() => copyText(directFormatted, '¡Monto a recibir copiado!')}
            title="Tocar para copiar monto numérico"
            className="w-full cursor-pointer text-left transition active:scale-[0.99]"
          >
            <div className="flex items-center justify-between gap-2 text-[11px] font-bold tracking-normal text-accent">
              <div className="flex min-w-0 items-center gap-1.5">
                <span aria-hidden="true" className="shrink-0 text-xs leading-none sm:hidden">
                  💰
                </span>
                <span className="hidden shrink-0 text-accent sm:inline-flex">
                  <MoneyBagIcon />
                </span>
                <span>{banks || 'RECIBES EN DESTINO'}</span>
              </div>
              <Copy className="h-3.5 w-3.5 shrink-0 opacity-85" />
            </div>
            <div className="mt-1 text-xl font-extrabold tabular-nums text-accent sm:text-2xl">
              {directFormatted} <span className="text-sm font-extrabold">{quote.destCurrencyCode}</span>
            </div>
          </button>

          {quote.calcRegime === 'STANDARD_FIAT' && active.eqUsdParallel > 0 && (
            <div className="space-y-1 border-t border-blue-500/20 pt-1.5">
              <div className="text-[10px] font-bold uppercase tracking-normal text-muted">
                EQUIVALENTE EN DÓLARES:
              </div>
              {quote.destCode === 'AR' ? (
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  <EquivBadge
                    tone="blue"
                    text={`≈ ${formatNumberEsCL(active.eqUsdParallel, 2, 2)} USD (Blue)`}
                    onClick={() => {
                      const eq = formatNumberEsCL(active.eqUsdParallel, 2, 2);
                      copyText(`Equivalente en dólares Blue:\n${directFormatted} ${quote.destCurrencyCode} = ${eq} $`, '¡Equivalente Blue copiado!');
                    }}
                  />
                  {active.eqUsdOfficial > 0 && (
                    <EquivBadge
                      tone="blue"
                      text={`≈ ${formatNumberEsCL(active.eqUsdOfficial, 2, 2)} USD (Oficial)`}
                      onClick={() => {
                        const eq = formatNumberEsCL(active.eqUsdOfficial, 2, 2);
                        copyText(`Equivalente en dólares Oficial:\n${directFormatted} ${quote.destCurrencyCode} = ${eq} $`, '¡Equivalente Oficial copiado!');
                      }}
                    />
                  )}
                </div>
              ) : (
                <EquivBadge
                  tone="blue"
                  text={`≈ ${formatNumberEsCL(active.eqUsdParallel, 2, 2)} USD`}
                  onClick={() => {
                    const eq = formatNumberEsCL(active.eqUsdParallel, 2, 2);
                    copyText(`Equivalente en dólares:\n${directFormatted} ${quote.destCurrencyCode} = ${eq} $`, '¡Equivalente en dólares copiado!');
                  }}
                />
              )}
            </div>
          )}
        </div>
      )}

      {/* Tarjeta 5 (3ra si no es VE): Datos importantes */}
      <QuoteDetailsCard quote={quote} onCopy={copyText} />

      {/* Botones finales siempre en la misma fila en móvil y PC */}
      <div className="grid grid-cols-2 gap-1.5 sm:gap-2">
        <Button
          variant="secondary"
          className="px-2 text-xs sm:px-4 sm:text-sm"
          onClick={() => copyText(whatsappText, 'Cotización copiada')}
        >
          <Copy className="h-4 w-4 shrink-0" />
          <span>Copiar Cotización</span>
        </Button>
        <Button
          variant="whatsapp"
          className="px-2 text-xs sm:px-4 sm:text-sm"
          onClick={() => {
            if (onShareWhatsApp) {
              onShareWhatsApp(whatsappText);
            } else {
              window.open(`https://wa.me/?text=${encodeURIComponent(whatsappText)}`, '_blank', 'noopener,noreferrer');
            }
          }}
        >
          <MessageCircle className="h-4 w-4 shrink-0" />
          <span>Enviar por WhatsApp</span>
        </Button>
      </div>
    </div>
  );
}
