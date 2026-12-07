import {
  COUNTRIES,
  MATRIX_ORIGINS,
  buildDailyRateWhatsAppMessage,
  formatNumberEsCL,
  type CountryCode,
} from '@wcambios/domain';
import { Button, useToast } from '@wcambios/ui';
import { Copy, MessageCircle } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useAdminData } from '../../context/AdminDataContext.tsx';

export function DailyRatesView() {
  const { routes, referenceDollars } = useAdminData();
  const { showToast } = useToast();
  const [origin, setOrigin] = useState<CountryCode>('CL');

  const originRoutes = useMemo(
    () => routes.filter((r) => r.origin_code === origin && r.dest_code !== 'ES'),
    [routes, origin],
  );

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

  const summaryText = useMemo(
    () =>
      `🌐 *TASAS DEL DÍA — ${COUNTRIES[origin].name}*\n\n` +
      originRoutes
        .map(
          (r) =>
            `• *${COUNTRIES[r.dest_code].name}*: ${formatNumberEsCL(r.published_rate ?? r.draft_rate ?? 0, 2, r.decimals)} (${r.rate_unit_label})`,
        )
        .join('\n'),
    [origin, originRoutes],
  );

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-subtle bg-card p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-extrabold text-primary">Tasas del Día</h2>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              className="text-xs"
              onClick={async () => {
                await navigator.clipboard.writeText(summaryText);
                showToast('Lista de tasas copiada', 'success');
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
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {MATRIX_ORIGINS.map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => setOrigin(code)}
              className={`min-h-[38px] rounded-xl px-3 text-xs font-bold transition ${
                origin === code ? 'bg-accent-soft text-accent' : 'bg-card-elevated text-muted hover:text-primary'
              }`}
            >
              {COUNTRIES[code].name}
            </button>
          ))}
        </div>
      </section>

      <section className="grid gap-2.5 sm:grid-cols-2">
        {originRoutes.map((r) => {
          const val = r.published_rate ?? r.draft_rate;
          const msg = buildRouteMsg(r);
          return (
            <div
              key={r.id}
              className="flex items-center justify-between gap-2 rounded-2xl border border-subtle bg-card p-3.5 shadow-xs"
            >
              <div>
                <div className="text-sm font-extrabold text-primary">{COUNTRIES[r.dest_code].name}</div>
                <div className="text-[11px] text-muted">
                  Mín: {r.min_amount_label} · {r.rate_unit_label}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <div className="text-right text-lg font-extrabold tabular-nums text-accent">
                  {val ? formatNumberEsCL(val, 2, r.decimals) : '-'}
                </div>
                <button
                  type="button"
                  title="Enviar tasa por WhatsApp"
                  onClick={() =>
                    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer')
                  }
                  className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg bg-[#25D366]/15 text-[#25D366] hover:bg-[#25D366]/25"
                >
                  <MessageCircle className="h-4 w-4" />
                </button>
              </div>
            </div>
          );
        })}
      </section>
    </div>
  );
}
