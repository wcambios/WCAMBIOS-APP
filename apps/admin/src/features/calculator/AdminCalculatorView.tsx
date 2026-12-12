import {
  CALCULATOR_DESTINATIONS,
  CALCULATOR_ORIGINS,
  COUNTRIES,
  calculateExchangeQuote,
  formatNumberEsCL,
  getAmountInputPrompt,
  getAvailableOperations,
  parseEsCLAmount,
  type CountryCode,
  type DollarRateType,
  type OperationMode,
} from '@wcambios/domain';
import {
  Button,
  CountryFlag,
  CurrencyInput,
  ExchangeRateSelector,
  QuoteResultCard,
  SearchableSelect,
  copyToClipboard,
  useToast,
} from '@wcambios/ui';
import { ArrowLeftRight, Calculator, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useAdminData } from '../../context/AdminDataContext.tsx';
import { MathPadModal } from '../math-pad/MathPadModal.tsx';
import { ManualRateModal } from './ManualRateModal.tsx';

function ManualRateIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="h-5 w-5 shrink-0">
      <path d="M12,23q-2.8,0-5.15-1.27T3,18.33V21H1V15H7v2H4.53q1.2,1.8 3.16,2.9T12,21q1.88,0 3.51-0.71t2.85-1.93t1.93-2.85T21,12h2q0,2.27-0.86,4.27t-2.36,3.5t-3.5,2.36T12,23Zm-0.9-4V17.7q-1.18-0.27-1.91-1.01T8.1,14.75L9.75,14.1q0.3,1.03 0.94,1.54t1.46,0.51t1.41-0.39t0.59-1.21q0-0.72-0.61-1.17t-2.19-1.03Q9.88,11.83 9.19,11.1T8.5,9.2q0-1.03 0.71-1.86t1.94-1.09V5H12.9V6.25q0.9,0.07 1.64,0.72q0.74,0.65 1.01,1.53l-1.6,0.65q-0.2-0.57-0.65-0.96T12.05,7.8q-0.88,0-1.34,0.37T10.25,9.2t0.58,1.03T12.9,11.1q1.8,0.65 2.4,1.53t0.6,1.92q0,0.73-0.25,1.28t-0.66,0.94t-0.96,0.63t-1.17,0.36V19H11.1ZM1,12Q1,9.73 1.86,7.72t2.36-3.5t3.5-2.36T12,1q2.8,0 5.15,1.27T21,5.68V3h2V9H17V7h2.48q-1.2-1.8-3.16-2.9T12,3Q10.13,3 8.49,3.71T5.64,5.64T3.71,8.49T3,12H1Z" />
    </svg>
  );
}

const ADMIN_MEMORY_KEY = 'wcambios_admin_quote_state';
const ADMIN_MEMORY_TTL_MS = 30 * 60 * 1000;

interface SavedAdminQuoteState {
  originCode: CountryCode;
  destCode: CountryCode;
  mode: OperationMode;
  amountRaw: string;
  dollarType?: DollarRateType;
  useOfficialDollar?: boolean;
  manualRateOverride: number | null;
  savedAt: number;
}

function loadSavedAdminState(): Partial<SavedAdminQuoteState> {
  try {
    const raw = localStorage.getItem(ADMIN_MEMORY_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as SavedAdminQuoteState;
    if (Date.now() - (parsed.savedAt || 0) > ADMIN_MEMORY_TTL_MS) return {};
    return parsed;
  } catch {
    return {};
  }
}

export function AdminCalculatorView() {
  const { countries, routes, referenceDollars } = useAdminData();
  const { showToast } = useToast();
  const initial = useMemo(() => loadSavedAdminState(), []);

  const [originCode, setOriginCode] = useState<CountryCode>(initial.originCode || 'CL');
  const [destCode, setDestCode] = useState<CountryCode>(initial.destCode || 'VE');
  const [mode, setMode] = useState<OperationMode>(initial.mode || 'SEND_ORIGIN');
  const [amountRaw, setAmountRaw] = useState(initial.amountRaw || '50.000');
  const [dollarType, setDollarType] = useState<DollarRateType>(
    initial.dollarType || (initial.useOfficialDollar ? 'OFFICIAL' : 'PARALLEL'),
  );
  const [manualRateOverride, setManualRateOverride] = useState<number | null>(initial.manualRateOverride ?? null);
  const [mathOpen, setMathOpen] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);

  useEffect(() => {
    try {
      const payload: SavedAdminQuoteState = {
        originCode,
        destCode,
        mode,
        amountRaw,
        dollarType,
        manualRateOverride,
        savedAt: Date.now(),
      };
      localStorage.setItem(ADMIN_MEMORY_KEY, JSON.stringify(payload));
    } catch {
      // ignorar
    }
  }, [originCode, destCode, mode, amountRaw, dollarType, manualRateOverride]);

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

  const originCountry = useMemo(() => countries.find((c) => c.code === originCode), [countries, originCode]);
  const destCountry = useMemo(() => countries.find((c) => c.code === destCode), [countries, destCode]);

  const activeRoute = useMemo(
    () => routes.find((r) => r.origin_code === originCode && r.dest_code === destCode),
    [routes, originCode, destCode],
  );

  // Buscar siempre referenceDollars por dest_code
  const destDollar = useMemo(
    () => referenceDollars.find((d) => d.country_code === destCode),
    [referenceDollars, destCode],
  );

  const amountNum = useMemo(() => parseEsCLAmount(amountRaw), [amountRaw]);
  const basePublishedRate = activeRoute?.published_rate ?? activeRoute?.draft_rate ?? 0;
  const appliedRate = manualRateOverride && manualRateOverride > 0 ? manualRateOverride : basePublishedRate;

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
      euroDollar: destDollar?.euro_rate ?? 0,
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

  const amountPrompt = useMemo(() => getAmountInputPrompt(originCode, destCode, mode), [originCode, destCode, mode]);
  const canSwap = CALCULATOR_ORIGINS.includes(destCode);

  const handleSwap = () => {
    if (!canSwap) return;
    const prev = originCode;
    setOriginCode(destCode);
    setDestCode(prev);
    setManualRateOverride(null);
  };

  return (
    <div className="space-y-2.5 sm:space-y-4">
      {/* Banner de referencia USDT Compra / Venta */}
      <div className="grid grid-cols-2 gap-2 rounded-2xl surface-card px-2 py-2 text-xs sm:px-3.5 sm:py-2.5">
        <div className="flex flex-col items-start gap-0.5 text-left sm:flex-row sm:items-center sm:justify-start sm:gap-1.5">
          <span className="inline-flex items-center gap-1.5 font-bold text-primary">
            <CountryFlag code={originCode} />
            <span>{COUNTRIES[originCode].name}</span>
          </span>
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted sm:text-xs">
            <span>(USDT Compra):</span>
            <strong className="font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">
              {originCountry?.usdt_buy_price ? formatNumberEsCL(originCountry.usdt_buy_price, 2, 4) : '-'}
            </strong>
          </span>
        </div>
        <div className="flex flex-col items-start gap-0.5 border-l border-subtle pl-2.5 text-left sm:flex-row sm:items-center sm:justify-end sm:gap-1.5">
          <span className="inline-flex items-center gap-1.5 font-bold text-primary">
            <CountryFlag code={destCode} />
            <span>{COUNTRIES[destCode].name}</span>
          </span>
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted sm:text-xs">
            <span>(USDT Venta):</span>
            <strong className="font-extrabold tabular-nums text-rose-600 dark:text-rose-400">
              {destCountry?.usdt_sell_price ? formatNumberEsCL(destCountry.usdt_sell_price, 2, 4) : '-'}
            </strong>
          </span>
        </div>
      </div>

      <section className="space-y-3 rounded-2xl surface-card p-[5px] sm:space-y-4 sm:p-5">
        {/* Origen, Swap y Destino en una sola fila también en móvil */}
        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-end gap-1.5 sm:gap-2.5">
          <SearchableSelect
            label="País Origen"
            value={originCode}
            onChange={(val) => {
              setOriginCode(val as CountryCode);
              setManualRateOverride(null);
            }}
            options={CALCULATOR_ORIGINS.map((code) => ({
              value: code,
              icon: <CountryFlag code={code} />,
              label: COUNTRIES[code].name,
              sublabel: COUNTRIES[code].currencyLabel,
            }))}
          />
          <button
            type="button"
            disabled={!canSwap}
            onClick={handleSwap}
            title="Invertir países"
            aria-label="Invertir países"
            className="mb-0.5 inline-flex min-h-[44px] min-w-[40px] cursor-pointer items-center justify-center rounded-xl border border-control bg-button-secondary text-accent shadow-btn transition hover:border-accent-subtle hover:bg-accent-soft active:scale-95 disabled:cursor-not-allowed disabled:opacity-35 sm:min-w-[44px]"
          >
            <ArrowLeftRight className="h-4 w-4" />
          </button>
          <SearchableSelect
            label="País Destino"
            value={destCode}
            onChange={(val) => {
              setDestCode(val as CountryCode);
              setManualRateOverride(null);
            }}
            options={validDestinations.map((code) => ({
              value: code,
              icon: <CountryFlag code={code} />,
              label: COUNTRIES[code].name,
              sublabel: COUNTRIES[code].currencyLabel,
            }))}
          />
        </div>

        {/* Operación: select en móvil, 3 botones en PC */}
        <div className="sm:hidden">
          <SearchableSelect
            label="TIPO DE OPERACIÓN"
            value={mode}
            onChange={(val) => setMode(val as OperationMode)}
            options={availableOps.map((op) => ({
              value: op.mode,
              label: op.label,
            }))}
          />
        </div>

        <div className="hidden space-y-1.5 sm:block">
          <label className="block text-xs font-semibold uppercase tracking-normal text-muted">TIPO DE OPERACIÓN</label>
          <div className="grid grid-cols-1 gap-1.5 rounded-xl bg-input p-1 sm:grid-cols-3">
            {availableOps.map((op) => (
              <button
                key={op.mode}
                type="button"
                onClick={() => {
                  (document.activeElement as HTMLElement | null)?.blur?.();
                  setMode(op.mode);
                }}
                className={`min-h-[42px] cursor-pointer rounded-lg border px-2.5 py-1.5 text-xs font-bold transition ${
                  op.mode === mode
                    ? 'selected-subtle shadow-2xs'
                    : 'border-transparent text-muted hover:text-primary'
                }`}
              >
                {op.label}
              </button>
            ))}
          </div>
        </div>

        {/* Fila de Monto: Tasa Manual + Calculadora + Input de monto */}
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="block text-xs font-semibold text-primary">{amountPrompt}</label>
            {manualRateOverride && (
              <button
                type="button"
                onClick={() => setManualRateOverride(null)}
                aria-label="Quitar tasa manual"
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-rose-500/15 px-2 py-0.5 text-[11px] font-bold text-rose-500 transition hover:bg-rose-500/25"
              >
                <span>Manual: {formatNumberEsCL(manualRateOverride, 2, 6)}</span>
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2">
            <Button
              variant={manualRateOverride ? 'primary' : 'secondary'}
              onClick={() => setManualOpen(true)}
              aria-label="Tasa Manual"
              title={manualRateOverride ? `Tasa Manual: ${formatNumberEsCL(manualRateOverride, 2, 6)}` : 'Tasa Manual'}
              className="h-[38px] w-[38px] shrink-0 px-0 text-xs sm:w-auto sm:px-3"
            >
              <ManualRateIcon />
              <span className="hidden sm:inline">
                {manualRateOverride ? `Manual: ${formatNumberEsCL(manualRateOverride, 2, 6)}` : 'Tasa Manual'}
              </span>
            </Button>
            <Button
              variant="secondary"
              onClick={() => setMathOpen(true)}
              aria-label="Calculadora"
              title="Calculadora Auxiliar"
              className="h-[38px] w-[38px] shrink-0 px-0 text-xs sm:w-auto sm:px-3"
            >
              <Calculator className="h-5 w-5 shrink-0 text-accent sm:h-4 sm:w-4" />
              <span className="hidden sm:inline">Calculadora</span>
            </Button>
            <div className="min-w-0 flex-1">
              <CurrencyInput
                value={amountRaw}
                onChange={setAmountRaw}
                onClear={() => setAmountRaw('')}
                liveFormat
                currencyCode={amountCurrencyHint}
                placeholder="Ejemplo: 10000"
              />
            </div>
          </div>
        </div>

        {destCode === 'VE' && mode === 'RECEIVE_USD' && (
          <ExchangeRateSelector
            value={dollarType}
            onChange={setDollarType}
            parallelDollar={destDollar?.parallel_rate ?? quote?.parallelDollar ?? 0}
            euroDollar={destDollar?.euro_rate ?? quote?.euroDollar ?? 0}
            officialDollar={destDollar?.official_rate ?? quote?.officialDollar ?? 0}
          />
        )}
      </section>

      {quote ? (
        <QuoteResultCard
          quote={quote}
          dollarType={dollarType}
          onCopy={async (text, label) => {
            const ok = await copyToClipboard(text);
            if (ok) showToast(label, 'success');
            else showToast('No se pudo copiar al portapapeles', 'error');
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
      <ManualRateModal
        open={manualOpen}
        onClose={() => setManualOpen(false)}
        routeLabel={`${COUNTRIES[originCode].name} → ${COUNTRIES[destCode].name}`}
        publishedRate={basePublishedRate}
        currentManualRate={manualRateOverride}
        onApply={setManualRateOverride}
      />
    </div>
  );
}
