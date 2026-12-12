import {
  ALL_COUNTRY_ORDER,
  COUNTRIES,
  formatNumberInputEsCL,
  formatValueForEsCLInput,
  parseEsCLNumber,
} from '@wcambios/domain';
import { Button, CountryFlag, Input, SectionCard, useToast } from '@wcambios/ui';
import { Save, SlidersHorizontal } from 'lucide-react';
import { useEffect, useState } from 'react';
import { adminApi } from '../../services/adminApi.ts';
import type { CountryRow, ExchangeRouteRow } from '../../types/admin.ts';

export function P2PFiltersCard({
  countries,
  onSaved,
}: {
  countries: CountryRow[];
  onSaved: (nextCountries: CountryRow[], nextRoutes: ExchangeRouteRow[]) => void;
}) {
  const { showToast } = useToast();
  const [rows, setRows] = useState<CountryRow[]>([]);
  const [minSendTexts, setMinSendTexts] = useState<Record<string, string>>({});
  const [sigmaTexts, setSigmaTexts] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const rank = new Map(ALL_COUNTRY_ORDER.map((c, idx) => [c, idx]));
    const sorted = [...countries].sort((a, b) => (rank.get(a.code) ?? 99) - (rank.get(b.code) ?? 99));
    setRows(sorted);
    const minSends: Record<string, string> = {};
    const sigmas: Record<string, string> = {};
    for (const c of sorted) {
      minSends[c.code] = formatValueForEsCLInput(c.min_send_amount, 2);
      sigmas[c.code] = formatValueForEsCLInput(c.p2p_sigma, 2);
    }
    setMinSendTexts(minSends);
    setSigmaTexts(sigmas);
  }, [countries]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const payload = rows.map((r) => {
        const minSendVal = parseEsCLNumber(minSendTexts[r.code] || '') ?? r.min_send_amount;
        const sigmaVal = parseEsCLNumber(sigmaTexts[r.code] || '') ?? r.p2p_sigma;
        return {
          code: r.code,
          minSendAmount: Math.max(0.01, minSendVal || r.min_send_amount || 1),
          p2pPages: Math.max(1, Math.min(30, Number(r.p2p_pages) || 10)),
          p2pPayTypes: r.p2p_pay_types,
          p2pDecimals: Math.max(0, Math.min(6, Number(r.p2p_decimals) || 3)),
          p2pSigma: Math.max(0.1, Math.min(5, sigmaVal || 1)),
        };
      });
      const res = await adminApi.updateP2PFilters(payload);
      onSaved(res.countries, res.routes);
      showToast('Filtros Binance P2P y montos actualizados', 'success');
    } catch {
      showToast('Error guardando filtros P2P', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SectionCard
      title="Filtros Binance P2P"
      icon={<SlidersHorizontal className="h-4 w-4 shrink-0 text-accent" />}
      subtitle="Filtra por monto en Binance (página 1) y usa Páginas como tope de respaldo hasta reunir 10 anuncios obligatorios por lado."
      actions={
        <Button onClick={() => void handleSave()} disabled={saving} className="text-xs">
          <Save className="h-4 w-4" /> Guardar Filtros
        </Button>
      }
    >
      <div className="space-y-2.5">
        {rows.map((r, idx) => (
          <div key={r.code} className="overflow-hidden rounded-xl surface-subcard text-xs">
            <div className="surface-subcard-header flex items-center justify-between gap-2 px-3 py-2">
              <span className="inline-flex items-center gap-1.5 font-extrabold text-primary">
                <CountryFlag code={r.code} />
                <span>{r.name}</span>
              </span>
              <span className="rounded-md bg-accent-soft px-2 py-0.5 text-[10px] font-bold text-accent">
                {r.currency_code}
              </span>
            </div>
            <div className="space-y-2 p-[5px] sm:p-3">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <label className="text-[11px] text-muted">
                  Mín. anuncio ({r.currency_code})
                  <Input
                    type="text"
                    inputMode="decimal"
                    value={minSendTexts[r.code] ?? formatValueForEsCLInput(r.min_send_amount, 2)}
                    onChange={(e) => {
                      const formatted = formatNumberInputEsCL(e.target.value, 2);
                      setMinSendTexts((prev) => ({ ...prev, [r.code]: formatted }));
                    }}
                    className="mt-1 text-xs sm:text-xs"
                  />
                </label>
                <label className="text-[11px] text-muted">
                  Páginas (respaldo)
                  <Input
                    type="number"
                    min={1}
                    max={30}
                    value={r.p2p_pages}
                    onChange={(e) =>
                      setRows((prev) =>
                        prev.map((p, i) => (i === idx ? { ...p, p2p_pages: Number(e.target.value) } : p)),
                      )
                    }
                    className="mt-1 text-xs sm:text-xs"
                  />
                </label>
                <label className="text-[11px] text-muted">
                  Decimales
                  <Input
                    type="number"
                    min={0}
                    max={6}
                    value={r.p2p_decimals}
                    onChange={(e) =>
                      setRows((prev) =>
                        prev.map((p, i) => (i === idx ? { ...p, p2p_decimals: Number(e.target.value) } : p)),
                      )
                    }
                    className="mt-1 text-xs sm:text-xs"
                  />
                </label>
                <label className="text-[11px] text-muted">
                  Sigma (σ)
                  <Input
                    type="text"
                    inputMode="decimal"
                    value={sigmaTexts[r.code] ?? formatValueForEsCLInput(r.p2p_sigma, 2)}
                    onChange={(e) => {
                      const formatted = formatNumberInputEsCL(e.target.value, 2);
                      setSigmaTexts((prev) => ({ ...prev, [r.code]: formatted }));
                    }}
                    className="mt-1 text-xs sm:text-xs"
                  />
                </label>
              </div>
              <Input
                type="text"
                value={r.p2p_pay_types}
                onChange={(e) =>
                  setRows((prev) => prev.map((p, i) => (i === idx ? { ...p, p2p_pay_types: e.target.value } : p)))
                }
                placeholder="Métodos separados por coma"
                className="px-2.5 text-[11px] font-normal sm:text-[11px]"
              />
            </div>
          </div>
        ))}
      </div>
    </SectionCard>
  );
}
