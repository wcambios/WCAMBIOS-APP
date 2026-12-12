import {
  ALL_COUNTRY_ORDER,
  COUNTRIES,
  UPDATER_ORIGINS,
  formatDateTimeCL,
  formatNumberInputEsCL,
  formatValueForEsCLInput,
  parseEsCLNumber,
  type CountryCode,
} from '@wcambios/domain';
import { Button, CountryFlag, Input, SectionCard } from '@wcambios/ui';
import { Banknote, RefreshCw, RotateCcw, Save } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { ReferenceDollarRow } from '../../types/admin.ts';

interface ReferenceDollarsCardProps {
  referenceDollars: ReferenceDollarRow[];
  busy: boolean;
  onChangeRow: (countryCode: CountryCode, patch: Partial<ReferenceDollarRow>) => void;
  onSaveRow: (row: ReferenceDollarRow) => Promise<void>;
  onRestoreApi: (row: ReferenceDollarRow) => Promise<void>;
  onRefreshAll: () => Promise<void>;
}

export function ReferenceDollarsCard({
  referenceDollars,
  busy,
  onChangeRow,
  onSaveRow,
  onRestoreApi,
  onRefreshAll,
}: ReferenceDollarsCardProps) {
  const [draftTexts, setDraftTexts] = useState<Record<string, { parallel: string; euro: string; official: string }>>({});

  const ordered = useMemo(() => {
    const rank = new Map(ALL_COUNTRY_ORDER.map((c, idx) => [c, idx]));
    return [...referenceDollars]
      .filter((d) => UPDATER_ORIGINS.includes(d.country_code))
      .sort((a, b) => (rank.get(a.country_code) ?? 99) - (rank.get(b.country_code) ?? 99));
  }, [referenceDollars]);

  useEffect(() => {
    const next: Record<string, { parallel: string; euro: string; official: string }> = {};
    for (const d of ordered) {
      next[d.country_code] = {
        parallel: formatValueForEsCLInput(d.parallel_rate, 4),
        euro: formatValueForEsCLInput(d.euro_rate ?? 0, 4),
        official: formatValueForEsCLInput(d.official_rate, 4),
      };
    }
    setDraftTexts(next);
  }, [ordered]);

  const handleRateChange = (code: CountryCode, field: 'parallel' | 'euro' | 'official', raw: string) => {
    const formatted = formatNumberInputEsCL(raw, 4);
    setDraftTexts((prev) => ({
      ...prev,
      [code]: { ...(prev[code] || { parallel: '', euro: '', official: '' }), [field]: formatted },
    }));
    const parsed = parseEsCLNumber(formatted);
    if (parsed !== null) {
      if (field === 'parallel') onChangeRow(code, { parallel_rate: parsed });
      else if (field === 'euro') onChangeRow(code, { euro_rate: parsed });
      else onChangeRow(code, { official_rate: parsed });
    }
  };

  return (
    <SectionCard
      title="Dólares de Referencia (BCV / Euro / Paralelo / TRM)"
      icon={<Banknote className="h-4 w-4 shrink-0 text-accent" />}
      subtitle="Si falla una API externa se conserva el último valor válido en D1."
      actions={
        <Button variant="secondary" onClick={() => void onRefreshAll()} disabled={busy} className="text-xs">
          <RefreshCw className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`} />
          Actualizar desde APIs
        </Button>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        {ordered.map((d) => {
          const meta = COUNTRIES[d.country_code];
          const texts = draftTexts[d.country_code] || {
            parallel: formatValueForEsCLInput(d.parallel_rate, 4),
            euro: formatValueForEsCLInput(d.euro_rate ?? 0, 4),
            official: formatValueForEsCLInput(d.official_rate, 4),
          };
          const showEuroField = d.country_code === 'VE';
          return (
            <div
              key={d.country_code}
              className={`flex flex-col overflow-hidden rounded-xl surface-subcard text-xs ${
                d.manual_override === 1 ? 'border-accent-subtle' : ''
              }`}
            >
              <div className="surface-subcard-header flex items-center justify-between gap-2 px-3 py-2">
                <div>
                  <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-primary">
                    <CountryFlag code={d.country_code} />
                    <span>{meta?.name || d.country_code}</span>
                  </span>
                  {d.updated_at > 0 && (
                    <div className="text-[10px] tabular-nums text-muted">
                      Act: {formatDateTimeCL(d.updated_at)}
                    </div>
                  )}
                </div>
                <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-muted hover:text-primary">
                  <input
                    type="checkbox"
                    checked={d.manual_override === 1}
                    onChange={(e) => onChangeRow(d.country_code, { manual_override: e.target.checked ? 1 : 0 })}
                  />
                  <span>Manual</span>
                </label>
              </div>

              <div className={`grid gap-2 p-[5px] sm:p-3 ${showEuroField ? 'grid-cols-3' : 'grid-cols-2'}`}>
                <label className="text-[11px] text-muted">
                  {d.parallel_source}
                  <Input
                    type="text"
                    inputMode="decimal"
                    value={texts.parallel}
                    onChange={(e) => handleRateChange(d.country_code, 'parallel', e.target.value)}
                    className="mt-1 text-xs sm:text-xs"
                  />
                </label>
                {showEuroField && (
                  <label className="text-[11px] text-muted">
                    {d.euro_source || 'Euro BCV'}
                    <Input
                      type="text"
                      inputMode="decimal"
                      value={texts.euro}
                      onChange={(e) => handleRateChange(d.country_code, 'euro', e.target.value)}
                      className="mt-1 text-xs sm:text-xs"
                    />
                  </label>
                )}
                <label className="text-[11px] text-muted">
                  {d.official_source}
                  <Input
                    type="text"
                    inputMode="decimal"
                    value={texts.official}
                    onChange={(e) => handleRateChange(d.country_code, 'official', e.target.value)}
                    className="mt-1 text-xs sm:text-xs"
                  />
                </label>
              </div>

              <div className="surface-card-footer mt-auto flex gap-2 px-3 py-2">
                {d.manual_override === 1 && (
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() => void onRestoreApi(d)}
                    className="min-h-[36px] flex-1 text-xs"
                  >
                    <RotateCcw className="h-3.5 w-3.5 text-accent" />
                    Restaurar API
                  </Button>
                )}
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() => void onSaveRow(d)}
                  className="min-h-[36px] flex-1 text-xs"
                >
                  <Save className="h-3.5 w-3.5" />
                  Guardar {meta?.name || d.country_code}
                </Button>
              </div>
            </div>
          );
        })}
      </div>
    </SectionCard>
  );
}
