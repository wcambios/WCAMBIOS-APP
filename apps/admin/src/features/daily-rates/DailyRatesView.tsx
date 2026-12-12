import {
  CALCULATOR_ORIGINS,
  COUNTRIES,
  buildDailyRateWhatsAppMessage,
  formatDateTimeCL,
  formatNumberEsCL,
  sortRoutesForOrigin,
  type CountryCode,
} from '@wcambios/domain';
import { Button, CountryFlag, Input, SectionCard, copyToClipboard, useToast } from '@wcambios/ui';
import { Copy, ListChecks, MessageCircle, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useAdminData } from '../../context/AdminDataContext.tsx';

export function DailyRatesView() {
  const { routes, referenceDollars, lastPublishedAt } = useAdminData();
  const { showToast } = useToast();
  const [origin, setOrigin] = useState<CountryCode>('CL');
  const [search, setSearch] = useState('');

  const originRoutes = useMemo(() => {
    const sorted = sortRoutesForOrigin(
      origin,
      routes.filter((r) => r.origin_code === origin && r.dest_code !== 'ES'),
    );
    const q = search.trim().toLowerCase();
    if (!q) return sorted;
    return sorted.filter(
      (r) =>
        COUNTRIES[r.dest_code].name.toLowerCase().includes(q) ||
        r.dest_code.toLowerCase().includes(q) ||
        r.rate_unit_label.toLowerCase().includes(q),
    );
  }, [routes, origin, search]);

  const buildRouteMsg = (r: (typeof originRoutes)[number]) => {
    const d = referenceDollars.find((row) => row.country_code === r.dest_code);
    return buildDailyRateWhatsAppMessage({
      originCode: origin,
      destCode: r.dest_code,
      rate: r.published_rate ?? r.draft_rate ?? 0,
      parallelDollar: d?.parallel_rate ?? 1,
      officialDollar: d?.official_rate ?? 1,
      minAmountLabel: r.min_amount_label,
      rateUnitLabel: r.rate_unit_label,
    });
  };

  const originDollar = useMemo(
    () => referenceDollars.find((d) => d.country_code === origin),
    [referenceDollars, origin],
  );

  const summaryText = useMemo(
    () =>
      `🌐 *TASAS DEL DÍA — ${COUNTRIES[origin].name}*\n` +
      (lastPublishedAt ? `_Actualizado: ${formatDateTimeCL(lastPublishedAt)}_\n\n` : '\n') +
      originRoutes
        .map((r) => {
          const val = r.published_rate ?? r.draft_rate ?? 0;
          return `• *${COUNTRIES[r.dest_code].name}*: ${formatNumberEsCL(val, Math.min(2, r.decimals), r.decimals)} (${r.rate_unit_label})`;
        })
        .join('\n'),
    [origin, originRoutes, lastPublishedAt],
  );

  return (
    <div className="space-y-4">
      <SectionCard
        title="Tasas del Día"
        icon={<ListChecks className="h-4 w-4 shrink-0 text-accent" />}
        subtitle="Selecciona un país de origen para ver, copiar o enviar las tasas publicadas."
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
              className="text-xs"
              onClick={() =>
                window.open(`https://wa.me/?text=${encodeURIComponent(summaryText)}`, '_blank', 'noopener,noreferrer')
              }
            >
              <MessageCircle className="h-4 w-4" />
              WhatsApp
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
              className={`inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition ${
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
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-subtle bg-input px-3 py-2 text-xs tabular-nums">
            <span className="font-semibold text-muted">
              Dólar {COUNTRIES[origin].name}:{' '}
              <strong className="text-primary">{formatNumberEsCL(originDollar.parallel_rate, 2, 2)}</strong>
            </span>
            {origin === 'VE' && (
              <span className="font-semibold text-muted">
                Dólar Oficial BCV:{' '}
                <strong className="text-accent">{formatNumberEsCL(originDollar.official_rate, 2, 2)}</strong>
              </span>
            )}
          </div>
        )}

        <Input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar país destino o moneda..."
          startAdornment={<Search className="h-4 w-4 text-muted" />}
          className="rounded-xl text-xs font-normal sm:text-xs"
        />
      </SectionCard>

      <section className="grid gap-2.5 sm:grid-cols-2">
        {originRoutes.map((r) => {
          const val = r.published_rate ?? r.draft_rate;
          const destDollar = referenceDollars.find((d) => d.country_code === r.dest_code);
          const msg = buildRouteMsg(r);
          return (
            <div
              key={r.id}
              className="overflow-hidden rounded-2xl surface-card"
            >
              <div className="surface-card-header flex items-center justify-between gap-2 px-3 py-2">
                <div className="flex min-w-0 items-center gap-1.5 text-sm font-extrabold text-primary">
                  <CountryFlag code={r.dest_code} />
                  <span className="truncate">{COUNTRIES[r.dest_code].name}</span>
                  {r.published_rate === null && (
                    <span className="shrink-0 rounded bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-bold text-amber-600 dark:text-amber-400">
                      BORRADOR
                    </span>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="text-base font-extrabold tabular-nums text-accent sm:text-lg">
                    {val ? formatNumberEsCL(val, Math.min(2, r.decimals), r.decimals) : '-'}
                  </span>
                  <button
                    type="button"
                    title="Enviar tasa por WhatsApp"
                    onClick={() =>
                      window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer')
                    }
                    className="inline-flex min-h-[34px] min-w-[34px] cursor-pointer items-center justify-center rounded-lg border border-[#25D366]/35 bg-[#25D366]/15 text-[#169C46] shadow-btn transition hover:bg-[#25D366]/30 dark:text-[#25D366]"
                  >
                    <MessageCircle className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <div className="space-y-1 p-3 text-[11px]">
                <div className="text-muted">
                  Mín: <strong className="text-primary">{r.min_amount_label}</strong> · {r.rate_unit_label}
                </div>
                {destDollar && COUNTRIES[r.dest_code].calcRegime !== 'USD_INVERTED' && (
                  <div className="tabular-nums text-muted">
                    USD {r.dest_code === 'VE' ? 'Par' : 'Ref'}: {formatNumberEsCL(destDollar.parallel_rate, 2, 2)}
                    {(r.dest_code === 'VE' || r.dest_code === 'AR') &&
                      ` · Of: ${formatNumberEsCL(destDollar.official_rate, 2, 2)}`}
                  </div>
                )}
                <div className="break-words text-[10px] leading-snug text-muted/85">
                  {COUNTRIES[r.dest_code].operationalBanks}
                </div>
              </div>
            </div>
          );
        })}
      </section>
    </div>
  );
}
