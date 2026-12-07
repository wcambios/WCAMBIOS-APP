import {
  CALCULATOR_DESTINATIONS,
  CALCULATOR_ORIGINS,
  COUNTRIES,
  calculateExchangeQuote,
  getAvailableOperations,
  type CountryCode,
  type OperationMode,
} from '@wcambios/domain';
import { Button, CurrencyInput, QuoteResultCard, SearchableSelect, useToast } from '@wcambios/ui';
import { Calculator } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useAdminData } from '../../context/AdminDataContext.tsx';
import { MathPadModal } from '../math-pad/MathPadModal.tsx';

function parseNumericInput(raw: string): number {
  if (!raw) return 0;
  const hasComma = raw.includes(',');
  const cleaned = hasComma ? raw.replace(/\./g, '').replace(',', '.') : raw.replace(/,/g, '.');
  const num = Number(cleaned);
  return Number.isFinite(num) && num > 0 ? num : 0;
}

export function AdminCalculatorView() {
  const { routes, referenceDollars } = useAdminData();
  const { showToast } = useToast();

  const [originCode, setOriginCode] = useState<CountryCode>('CL');
  const [destCode, setDestCode] = useState<CountryCode>('VE');
  const [mode, setMode] = useState<OperationMode>('SEND_ORIGIN');
  const [amountRaw, setAmountRaw] = useState('50000');
  const [useOfficialDollar, setUseOfficialDollar] = useState(false);
  const [mathOpen, setMathOpen] = useState(false);

  const validDestinations = useMemo(
    () => CALCULATOR_DESTINATIONS.filter((c) => c !== originCode),
    [originCode],
  );

  useEffect(() => {
    if (!validDestinations.includes(destCode)) {
      setDestCode(validDestinations[0]);
    }
  }, [validDestinations, destCode]);

  const availableOps = useMemo(() => getAvailableOperations(originCode, destCode), [originCode, destCode]);
  useEffect(() => {
    if (availableOps.length > 0 && !availableOps.some((o) => o.mode === mode)) {
      setMode(availableOps[0].mode);
    }
  }, [availableOps, mode]);

  const activeRoute = useMemo(
    () => routes.find((r) => r.origin_code === originCode && r.dest_code === destCode),
    [routes, originCode, destCode],
  );

  // IMPORTANT: Always look up referenceDollars by dest_code to match pricing regimes
  const destDollar = useMemo(
    () => referenceDollars.find((d) => d.country_code === destCode),
    [referenceDollars, destCode],
  );

  const amountNum = useMemo(() => parseNumericInput(amountRaw), [amountRaw]);
  const appliedRate = activeRoute?.published_rate ?? activeRoute?.draft_rate ?? 0;

  const quote = useMemo(() => {
    if (!activeRoute || appliedRate <= 0 || amountNum <= 0) return null;
    return calculateExchangeQuote({
      originCode,
      destCode,
      mode,
      amount: amountNum,
      rate: appliedRate,
      parallelDollar: destDollar?.parallel_rate ?? 1,
      officialDollar: destDollar?.official_rate ?? 1,
      minAmountLabel: activeRoute.min_amount_label,
      rateUnitLabel: activeRoute.rate_unit_label,
    });
  }, [activeRoute, appliedRate, amountNum, originCode, destCode, mode, destDollar]);

  const amountCurrencyHint =
    mode === 'SEND_ORIGIN'
      ? COUNTRIES[originCode].displayCurrencyCode
      : mode === 'RECEIVE_USD'
        ? 'USD'
        : COUNTRIES[destCode].displayCurrencyCode;

  return (
    <div className="space-y-4">
      <section className="space-y-4 rounded-2xl border border-subtle bg-card p-4 shadow-sm sm:p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-extrabold uppercase tracking-wider text-muted">Cotizador Instantáneo Admin</h2>
          <Button variant="secondary" onClick={() => setMathOpen(true)} className="px-3 text-xs">
            <Calculator className="h-4 w-4 text-emerald-500" />
            Calculadora
          </Button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <SearchableSelect
            label="País Origen"
            value={originCode}
            onChange={(val) => setOriginCode(val as CountryCode)}
            options={CALCULATOR_ORIGINS.map((code) => ({
              value: code,
              label: COUNTRIES[code].name,
              sublabel: COUNTRIES[code].currencyLabel,
            }))}
          />
          <SearchableSelect
            label="País Destino"
            value={destCode}
            onChange={(val) => setDestCode(val as CountryCode)}
            options={validDestinations.map((code) => ({
              value: code,
              label: COUNTRIES[code].name,
              sublabel: COUNTRIES[code].currencyLabel,
            }))}
          />
        </div>

        <div className="grid grid-cols-1 gap-1.5 rounded-xl bg-input p-1 sm:grid-cols-3">
          {availableOps.map((op) => (
            <button
              key={op.mode}
              type="button"
              onClick={() => {
                (document.activeElement as HTMLElement | null)?.blur?.();
                setMode(op.mode);
              }}
              className={`min-h-[42px] rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
                op.mode === mode ? 'bg-card text-accent shadow-xs' : 'text-muted hover:text-primary'
              }`}
            >
              {op.label}
            </button>
          ))}
        </div>

        <CurrencyInput
          label="Monto"
          value={amountRaw}
          onChange={setAmountRaw}
          onClear={() => setAmountRaw('')}
          currencyCode={amountCurrencyHint}
          placeholder="0"
        />
      </section>

      {quote ? (
        <QuoteResultCard
          quote={quote}
          useOfficialDollar={useOfficialDollar}
          onToggleOfficial={setUseOfficialDollar}
          onCopy={async (text, label) => {
            await navigator.clipboard.writeText(text);
            showToast(label, 'success');
          }}
        />
      ) : (
        <div className="rounded-2xl border border-subtle bg-card p-4 text-center text-xs text-muted">
          {appliedRate <= 0
            ? 'Esta ruta aún no tiene tasa publicada en el Actualizador.'
            : 'Ingresa un monto positivo para calcular.'}
        </div>
      )}

      <MathPadModal open={mathOpen} onClose={() => setMathOpen(false)} onInjectAmount={setAmountRaw} />
    </div>
  );
}
