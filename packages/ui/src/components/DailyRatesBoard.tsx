import {
  CALCULATOR_ORIGINS,
  COUNTRIES,
  buildDailyRateWhatsAppMessage,
  formatDateTimeCL,
  formatNumberEsCL,
  sortRoutesForOrigin,
  type CountryCode,
} from '@wcambios/domain';
import { Copy, ListChecks, MessageCircle, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { copyToClipboard } from '../utils/clipboard.ts';
import { Button } from './Button.tsx';
import { CountryFlag } from './CountryFlag.tsx';
import { Input } from './Input.tsx';
import { SectionCard } from './SectionCard.tsx';
import { useToast } from './ToastProvider.tsx';

export interface DailyRateItem {
  id: string;
  originCode: CountryCode;
  destCode: CountryCode;
  rate: number | null;
  decimals: number;
  minAmountLabel: string;
  rateUnitLabel: string;
  isDraft?: boolean;
}

export interface DailyReferenceDollarItem {
  countryCode: CountryCode;
  parallelRate: number;
  officialRate: number;
  euroRate?: number;
}

interface DailyRatesBoardProps {
  routes: DailyRateItem[];
  referenceDollars: DailyReferenceDollarItem[];
  lastPublishedAt: number;
  subtitle?: string;
  containerClassName?: string;
}

/** Tablero compartido de "Tasas del Día" usado en Admin y Cliente sin filtrar secretos ni márgenes. */
export function DailyRatesBoard({
  routes,
  referenceDollars,
  lastPublishedAt,
  subtitle = 'Selecciona un país de origen para ver, copiar o enviar las tasas publicadas.',
  containerClassName = 'flex h-[calc(100dvh-55px-env(safe-area-inset-top)-env(safe-area-inset-bottom))] flex-col gap-1.5 sm:h-[calc(100dvh-73px)] sm:gap-2.5',
}: DailyRatesBoardProps) {
  const { showToast } = useToast();
  const [origin, setOrigin] = useState<CountryCode>('CL');
  const [search, setSearch] = useState('');

  const originRoutes = useMemo(() => {
    const sorted = sortRoutesForOrigin(
      origin,
      routes.filter((r) => r.originCode === origin && r.destCode !== 'ES'),
    );
    const q = search.trim().toLowerCase();
    if (!q) return sorted;
    return sorted.filter(
      (r) =>
        COUNTRIES[r.destCode].name.toLowerCase().includes(q) ||
        r.destCode.toLowerCase().includes(q) ||
        r.rateUnitLabel.toLowerCase().includes(q),
    );
  }, [routes, origin, search]);

  const buildRouteMsg = (r: DailyRateItem) => {
    const d = referenceDollars.find((row) => row.countryCode === r.destCode);
    return buildDailyRateWhatsAppMessage({
      originCode: origin,
      destCode: r.destCode,
      rate: r.rate ?? 0,
      parallelDollar: d?.parallelRate ?? 1,
      euroDollar: d?.euroRate ?? 0,
      officialDollar: d?.officialRate ?? 1,
      minAmountLabel: r.minAmountLabel,
      rateUnitLabel: r.rateUnitLabel,
    });
  };

  const originDollar = useMemo(
    () => referenceDollars.find((d) => d.countryCode === origin),
    [referenceDollars, origin],
  );

  const summaryText = useMemo(
    () =>
      `🌐 *TASAS DEL DÍA — ${COUNTRIES[origin].name}*\n` +
      (lastPublishedAt ? `_Actualizado: ${formatDateTimeCL(lastPublishedAt)}_\n\n` : '\n') +
      originRoutes
        .map((r) => {
          const val = r.rate ?? 0;
          return `• *${COUNTRIES[r.destCode].name}*: ${formatNumberEsCL(val, Math.min(2, r.decimals), r.decimals)} (${r.rateUnitLabel})`;
        })
        .join('\n'),
    [origin, originRoutes, lastPublishedAt],
  );

  return (
    <div className={containerClassName}>
      <SectionCard
        title="Tasas del Día"
        icon={<ListChecks className="h-4 w-4 shrink-0 text-accent" />}
        subtitle={subtitle}
        actionsAlign="end"
        className="shrink-0"
        actions={
          <>
            <Button
              variant="secondary"
              className="text-xs"
              onClick={async () => {
                const ok = await copyToClipboard(summaryText);
                showToast(ok ? 'Lista de tasas copiada' : 'No se pudo copiar la lista', ok ? 'success' : 'error');
              }}
            >
              <Copy className="h-4 w-4" />
              Copiar Lista
            </Button>
            <Button
              variant="whatsapp"
              className="text-xs leading-none"
              onClick={() =>
                window.open(`https://wa.me/?text=${encodeURIComponent(summaryText)}`, '_blank', 'noopener,noreferrer')
              }
            >
              <MessageCircle className="h-4 w-4 shrink-0" />
              <span className="leading-none">WhatsApp</span>
            </Button>
          </>
        }
      >
        <div className="flex flex-wrap gap-1.5">
          {CALCULATOR_ORIGINS.map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => setOrigin(code)}
              className={`inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-md border px-2.5 text-xs font-bold transition sm:px-3 ${
                origin === code
                  ? 'selected-subtle shadow-btn'
                  : 'border-control bg-button-secondary text-muted shadow-btn hover:border-accent-subtle hover:bg-accent-soft hover:text-accent'
              }`}
            >
              <CountryFlag code={code} />
              <span>{COUNTRIES[code].name}</span>
            </button>
          ))}
        </div>

        {originDollar && origin !== 'US' && (
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 rounded-md border border-subtle bg-input px-[5px] py-[5px] text-xs leading-tight tabular-nums sm:px-3 sm:py-1.5">
            <span className="font-semibold text-muted">
              {origin === 'VE' ? 'Dólar Paralelo:' : `Dólar ${COUNTRIES[origin].name}:`}{' '}
              <strong className="text-primary">{formatNumberEsCL(originDollar.parallelRate, 2, 2)}</strong>
            </span>
            {origin === 'VE' && (
              <>
                <span className="font-semibold text-muted">
                  Dólar Euro:{' '}
                  <strong className="text-amber-600 dark:text-amber-400">
                    {formatNumberEsCL(originDollar.euroRate ?? 0, 2, 2)}
                  </strong>
                </span>
                <span className="font-semibold text-muted">
                  Dólar BCV:{' '}
                  <strong className="text-accent">{formatNumberEsCL(originDollar.officialRate, 2, 2)}</strong>
                </span>
              </>
            )}
          </div>
        )}

        <Input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onClear={() => setSearch('')}
          placeholder="Buscar país destino o moneda..."
          startAdornment={<Search className="h-4 w-4 text-muted" />}
          className="rounded-md text-xs font-normal sm:text-xs"
        />
      </SectionCard>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pr-0.5">
        <section className="grid gap-1.5 sm:grid-cols-2 sm:gap-2.5">
          {originRoutes.map((r) => {
            const destDollar = referenceDollars.find((d) => d.countryCode === r.destCode);
            const msg = buildRouteMsg(r);
            return (
              <div key={r.id} className="overflow-hidden rounded-lg surface-card">
                <div className="surface-card-header flex items-center justify-between gap-1.5 px-[5px] py-[5px] sm:px-2.5 sm:py-1.5">
                  <div className="flex min-w-0 items-center gap-1.5 text-sm font-extrabold text-primary">
                    <CountryFlag code={r.destCode} />
                    <span className="truncate">{COUNTRIES[r.destCode].name}</span>
                    {r.isDraft && (
                      <span className="shrink-0 rounded bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-bold text-amber-600 dark:text-amber-400">
                        BORRADOR
                      </span>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                    <span className="text-base font-extrabold tabular-nums text-accent sm:text-lg">
                      {r.rate ? formatNumberEsCL(r.rate, Math.min(2, r.decimals), r.decimals) : '-'}
                    </span>
                    <button
                      type="button"
                      title="Enviar tasa por WhatsApp"
                      onClick={() =>
                        window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer')
                      }
                      className="inline-flex min-h-[36px] shrink-0 cursor-pointer items-center justify-center gap-1 rounded-md border border-[#25D366]/35 bg-[#25D366]/15 px-2 text-xs leading-none font-bold text-[#169C46] shadow-btn transition hover:bg-[#25D366]/30 active:scale-95 dark:text-[#25D366]"
                    >
                      <MessageCircle className="h-4 w-4 shrink-0" />
                      <span className="leading-none">WhatsApp</span>
                    </button>
                  </div>
                </div>
                <div className="space-y-0.5 p-[5px] text-[11px] leading-tight sm:p-2">
                  <div className="tabular-nums text-muted">
                    Tasa:{' '}
                    <strong className="text-primary">
                      {r.rate ? formatNumberEsCL(r.rate, Math.min(2, r.decimals), r.decimals) : '-'}
                    </strong>{' '}
                    {r.rateUnitLabel}
                  </div>
                  {destDollar && COUNTRIES[r.destCode].calcRegime !== 'USD_INVERTED' && (
                    <div className="tabular-nums text-muted">
                      {r.destCode === 'VE' ? (
                        <>
                          Par: {formatNumberEsCL(destDollar.parallelRate, 2, 2)} · Euro:{' '}
                          {formatNumberEsCL(destDollar.euroRate ?? 0, 2, 2)} · BCV:{' '}
                          {formatNumberEsCL(destDollar.officialRate, 2, 2)}
                        </>
                      ) : (
                        <>
                          USD Ref: {formatNumberEsCL(destDollar.parallelRate, 2, 2)}
                          {r.destCode === 'AR' && ` · Of: ${formatNumberEsCL(destDollar.officialRate, 2, 2)}`}
                        </>
                      )}
                    </div>
                  )}
                  <div className="text-muted">
                    Mín: <strong className="text-primary">{r.minAmountLabel}</strong>
                  </div>
                  <div className="break-words text-[10px] leading-snug text-muted/85">
                    {COUNTRIES[r.destCode].operationalBanks}
                  </div>
                </div>
              </div>
            );
          })}
        </section>
      </div>
    </div>
  );
}
