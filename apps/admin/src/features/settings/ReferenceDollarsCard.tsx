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
import { Button, Checkbox, CountryFlag, NumericInput, SectionCard, SubCard } from '@wcambios/ui';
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

  const handleRateChange = (code: CountryCode, field: 'parallel' | 'euro' | 'official', formatted: string) => {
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
      actionsAlign="end"
      scrollableBody
      actions={
        <Button variant="secondary" onClick={() => void onRefreshAll()} disabled={busy} className="text-xs">
          <RefreshCw className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`} />
          Actualizar desde APIs
        </Button>
      }
    >
      <div className="grid gap-1.5 sm:grid-cols-2 sm:gap-2.5">
        {ordered.map((d) => {
          const meta = COUNTRIES[d.country_code];
          const texts = draftTexts[d.country_code] || {
            parallel: formatValueForEsCLInput(d.parallel_rate, 4),
            euro: formatValueForEsCLInput(d.euro_rate ?? 0, 4),
            official: formatValueForEsCLInput(d.official_rate, 4),
          };
          const showEuroField = d.country_code === 'VE';
          return (
            <SubCard
              key={d.country_code}
              active={d.manual_override === 1}
              className="text-xs"
              bodyClassName={`grid gap-1.5 p-[5px] sm:p-2 ${showEuroField ? 'grid-cols-3' : 'grid-cols-2'}`}
              headerLeft={
                <div className="leading-tight">
                  <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-primary">
                    <CountryFlag code={d.country_code} />
                    <span>{meta?.name || d.country_code}</span>
                  </span>
                  {d.updated_at > 0 && (
                    <div className="text-[10px] leading-tight tabular-nums text-muted">
                      Act: {formatDateTimeCL(d.updated_at)}
                    </div>
                  )}
                </div>
              }
              headerRight={
                <Checkbox
                  label="Manual"
                  checked={d.manual_override === 1}
                  onChange={(e) => onChangeRow(d.country_code, { manual_override: e.target.checked ? 1 : 0 })}
                />
              }
              footer={
                <>
                  {d.manual_override === 1 && (
                    <Button
                      variant="secondary"
                      disabled={busy}
                      onClick={() => void onRestoreApi(d)}
                      className="flex-1 text-xs"
                    >
                      <RotateCcw className="h-3.5 w-3.5 text-accent" />
                      Restaurar API
                    </Button>
                  )}
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() => void onSaveRow(d)}
                    className="flex-1 text-xs"
                  >
                    <Save className="h-3.5 w-3.5" />
                    Guardar {meta?.name || d.country_code}
                  </Button>
                </>
              }
            >
              <div className="block text-[11px] leading-tight text-muted">
                <div>
                  {d.country_code === 'VE' && d.parallel_source === 'Monitor dólar'
                    ? 'Paralelo (Monitor)'
                    : d.parallel_source}
                </div>
                <div className="mt-0.5">
                  <NumericInput
                    mode="es-CL"
                    min={0}
                    step={0.5}
                    maxDecimals={4}
                    ariaLabel={`Paralelo ${d.country_code}`}
                    value={texts.parallel}
                    onChange={(val) => handleRateChange(d.country_code, 'parallel', val)}
                  />
                </div>
              </div>
              {showEuroField && (
                <div className="block text-[11px] leading-tight text-muted">
                  <div>{d.euro_source || 'Euro BCV'}</div>
                  <div className="mt-0.5">
                    <NumericInput
                      mode="es-CL"
                      min={0}
                      step={0.5}
                      maxDecimals={4}
                      ariaLabel={`Euro ${d.country_code}`}
                      value={texts.euro}
                      onChange={(val) => handleRateChange(d.country_code, 'euro', val)}
                    />
                  </div>
                </div>
              )}
              <div className="block text-[11px] leading-tight text-muted">
                <div>{d.official_source}</div>
                <div className="mt-0.5">
                  <NumericInput
                    mode="es-CL"
                    min={0}
                    step={0.5}
                    maxDecimals={4}
                    ariaLabel={`Oficial ${d.country_code}`}
                    value={texts.official}
                    onChange={(val) => handleRateChange(d.country_code, 'official', val)}
                  />
                </div>
              </div>
            </SubCard>
          );
        })}
      </div>
    </SectionCard>
  );
}
