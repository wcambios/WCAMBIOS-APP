import {
  COUNTRIES,
  getAmountInputPrompt,
  getAvailableOperations,
  parseEsCLAmount,
  type CountryCode,
  type DollarRateType,
  type OperationMode,
  type QuoteResult,
} from '@wcambios/domain';
import {
  AppHeader,
  Button,
  CountryFlag,
  CurrencyInput,
  ExchangeRateSelector,
  QuoteResultCard,
  SearchableSelect,
  Spinner,
  ThemeProvider,
  ToastProvider,
  copyToClipboard,
  useToast,
} from '@wcambios/ui';
import { ArrowLeftRight, RefreshCw, ShieldCheck } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { fetchPublicMeta, requestPublicQuote, type PublicMetaResponse } from './services/publicApi.ts';

const MEMORY_KEY = 'wcambios_client_quote_state';
const MEMORY_TTL_MS = 30 * 60 * 1000;

interface SavedClientState {
  originCode: CountryCode;
  destCode: CountryCode;
  mode: OperationMode;
  amountRaw: string;
  dollarType?: DollarRateType;
  useOfficialDollar?: boolean;
  savedAt: number;
}

function loadSavedState(): Partial<SavedClientState> {
  try {
    const raw = localStorage.getItem(MEMORY_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as SavedClientState;
    if (Date.now() - (parsed.savedAt || 0) > MEMORY_TTL_MS) return {};
    return parsed;
  } catch {
    return {};
  }
}

function ClienteCalculatorView() {
  const { showToast } = useToast();
  const initial = useMemo(() => loadSavedState(), []);

  const [meta, setMeta] = useState<PublicMetaResponse | null>(null);
  const [metaLoading, setMetaLoading] = useState(true);
  const [metaError, setMetaError] = useState<string | null>(null);

  const [originCode, setOriginCode] = useState<CountryCode>(initial.originCode || 'CL');
  const [destCode, setDestCode] = useState<CountryCode>(initial.destCode || 'VE');
  const [mode, setMode] = useState<OperationMode>(initial.mode || 'SEND_ORIGIN');
  const [amountRaw, setAmountRaw] = useState<string>(initial.amountRaw || '50.000');
  const [dollarType, setDollarType] = useState<DollarRateType>(
    initial.dollarType || (initial.useOfficialDollar ? 'OFFICIAL' : 'PARALLEL'),
  );

  const [quote, setQuote] = useState<QuoteResult | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);

  const loadMeta = async (notify = false) => {
    setMetaLoading(true);
    setMetaError(null);
    try {
      const data = await fetchPublicMeta();
      setMeta(data);
      if (notify) showToast('Tasas actualizadas', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error de conexión';
      setMetaError(msg);
      if (notify) showToast(msg, 'error');
    } finally {
      setMetaLoading(false);
    }
  };

  useEffect(() => {
    void loadMeta(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persistencia de 30 minutos en localStorage
  useEffect(() => {
    try {
      const payload: SavedClientState = {
        originCode,
        destCode,
        mode,
        amountRaw,
        dollarType,
        savedAt: Date.now(),
      };
      localStorage.setItem(MEMORY_KEY, JSON.stringify(payload));
    } catch {
      // ignorar
    }
  }, [originCode, destCode, mode, amountRaw, dollarType]);

  const validDestinations = useMemo(() => {
    if (!meta) return [];
    const allowedDestCodes = new Set(
      meta.availableRoutes.filter((r) => r.originCode === originCode).map((r) => r.destCode),
    );
    return meta.destinations.filter((d) => d.code !== originCode && allowedDestCodes.has(d.code));
  }, [meta, originCode]);

  useEffect(() => {
    if (validDestinations.length > 0 && !validDestinations.some((d) => d.code === destCode)) {
      setDestCode(validDestinations[0].code);
    }
  }, [validDestinations, destCode]);

  const availableOps = useMemo(() => getAvailableOperations(originCode, destCode), [originCode, destCode]);

  useEffect(() => {
    if (availableOps.length > 0 && !availableOps.some((op) => op.mode === mode)) {
      setMode(availableOps[0].mode);
    }
  }, [availableOps, mode]);

  const numericAmount = useMemo(() => parseEsCLAmount(amountRaw), [amountRaw]);

  useEffect(() => {
    if (!meta || originCode === destCode || numericAmount <= 0) {
      setQuote(null);
      setQuoteError(null);
      return;
    }

    const handle = window.setTimeout(async () => {
      setQuoteLoading(true);
      setQuoteError(null);
      try {
        const res = await requestPublicQuote({
          originCode,
          destCode,
          mode,
          amount: numericAmount,
        });
        setQuote(res.quote);
      } catch (err) {
        setQuote(null);
        setQuoteError(err instanceof Error ? err.message : 'No se pudo cotizar');
      } finally {
        setQuoteLoading(false);
      }
    }, 220);

    return () => window.clearTimeout(handle);
  }, [meta, originCode, destCode, mode, numericAmount]);

  const activeOrigin = meta?.origins.find((o) => o.code === originCode);
  const activeDest = meta?.destinations.find((d) => d.code === destCode);
  const amountCurrencyHint =
    mode === 'SEND_ORIGIN'
      ? activeOrigin?.currencyCode || ''
      : mode === 'RECEIVE_USD'
        ? 'USD'
        : activeDest?.currencyCode || '';

  const amountPrompt = useMemo(() => getAmountInputPrompt(originCode, destCode, mode), [originCode, destCode, mode]);

  const canSwap = useMemo(() => {
    if (!meta) return false;
    const destIsOrigin = meta.origins.some((o) => o.code === destCode);
    const reverseExists = meta.availableRoutes.some((r) => r.originCode === destCode && r.destCode === originCode);
    return destIsOrigin && reverseExists;
  }, [meta, originCode, destCode]);

  const handleSwap = () => {
    if (!canSwap) return;
    const prevOrigin = originCode;
    setOriginCode(destCode);
    setDestCode(prevOrigin);
  };

  const handleCopy = async (text: string, label: string) => {
    const ok = await copyToClipboard(text);
    if (ok) showToast(label, 'success');
    else showToast('No se pudo copiar al portapapeles', 'error');
  };

  return (
    <div className="min-h-dvh bg-app pt-[50px] pb-8 text-primary">
      <AppHeader
        title="WCAMBIOS"
        onLogoClick={() => void loadMeta(true)}
        logoSpinning={metaLoading}
        logoTitle="Tocar logo para actualizar tasas"
        rightSlot={
          <Button
            variant="secondary"
            onClick={() => void loadMeta(true)}
            aria-label="Actualizar tasas"
            className="min-w-[38px] px-0 text-xs sm:w-auto sm:px-2.5"
          >
            <RefreshCw className={`h-4 w-4 shrink-0 text-accent ${metaLoading ? 'animate-spin' : ''}`} />
            <span className="hidden leading-none sm:inline">Recargar</span>
          </Button>
        }
      />

      <main className="mx-auto max-w-4xl space-y-2.5 p-[5px] sm:space-y-4 sm:px-4 sm:py-4">
        {metaLoading && !meta ? (
          <Spinner label="Conectando con servidor seguro..." />
        ) : metaError ? (
          <div className="space-y-3 rounded-2xl border border-rose-500/30 bg-card p-5 text-center">
            <p className="text-sm font-medium text-rose-400">{metaError}</p>
            <Button onClick={() => void loadMeta(true)}>Reintentar</Button>
          </div>
        ) : (
          <>
            <section className="space-y-3 rounded-2xl surface-card p-[5px] sm:space-y-4 sm:p-5">
              {/* Origen, Swap y Destino en una sola fila también en móvil */}
              <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-end gap-1.5 sm:gap-2.5">
                <SearchableSelect
                  label="País Origen"
                  value={originCode}
                  onChange={(val) => setOriginCode(val as CountryCode)}
                  options={(meta?.origins || []).map((o) => ({
                    value: o.code,
                    icon: <CountryFlag code={o.code} />,
                    label: o.name,
                    sublabel: o.currencyLabel,
                  }))}
                />
                <button
                  type="button"
                  disabled={!canSwap}
                  onClick={handleSwap}
                  title="Invertir origen y destino"
                  aria-label="Invertir países"
                  className="mb-0.5 inline-flex min-h-[44px] min-w-[40px] cursor-pointer items-center justify-center rounded-xl border border-control bg-button-secondary text-accent shadow-btn transition hover:border-accent-subtle hover:bg-accent-soft active:scale-95 disabled:cursor-not-allowed disabled:opacity-35 sm:min-w-[44px]"
                >
                  <ArrowLeftRight className="h-4 w-4" />
                </button>
                <SearchableSelect
                  label="País Destino"
                  value={destCode}
                  onChange={(val) => setDestCode(val as CountryCode)}
                  options={validDestinations.map((d) => ({
                    value: d.code,
                    icon: <CountryFlag code={d.code} />,
                    label: d.name,
                    sublabel: d.currencyLabel,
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
                <label className="block text-xs font-semibold uppercase tracking-normal text-muted">
                  TIPO DE OPERACIÓN
                </label>
                <div className="grid grid-cols-1 gap-1.5 rounded-xl bg-input p-1 sm:grid-cols-3">
                  {availableOps.map((op) => {
                    const active = op.mode === mode;
                    return (
                      <button
                        key={op.mode}
                        type="button"
                        onClick={() => {
                          (document.activeElement as HTMLElement | null)?.blur?.();
                          setMode(op.mode);
                        }}
                        className={`min-h-[42px] rounded-lg border px-2.5 py-1.5 text-xs font-bold transition ${
                          active
                            ? 'selected-subtle shadow-2xs'
                            : 'border-transparent text-muted hover:text-primary'
                        }`}
                      >
                        {op.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <CurrencyInput
                label={amountPrompt}
                value={amountRaw}
                onChange={setAmountRaw}
                onClear={() => setAmountRaw('')}
                liveFormat
                currencyCode={amountCurrencyHint}
                placeholder="Ejemplo: 10000"
              />

              {destCode === 'VE' && mode === 'RECEIVE_USD' && (quote || meta?.veDollars) && (
                <ExchangeRateSelector
                  value={dollarType}
                  onChange={setDollarType}
                  parallelDollar={quote?.parallelDollar ?? meta?.veDollars?.parallel ?? 0}
                  euroDollar={quote?.euroDollar ?? meta?.veDollars?.euro ?? 0}
                  officialDollar={quote?.officialDollar ?? meta?.veDollars?.official ?? 0}
                />
              )}
            </section>

            {quoteLoading && <Spinner label="Calculando cotización oficial..." />}
            {quoteError && !quoteLoading && (
              <div className="rounded-2xl border border-rose-500/30 bg-card p-4 text-center text-sm text-rose-400">
                {quoteError}
              </div>
            )}
            {quote && !quoteLoading && (
              <QuoteResultCard
                quote={quote}
                dollarType={dollarType}
                onCopy={handleCopy}
              />
            )}

            <footer className="flex items-center justify-center gap-1.5 pt-2 text-center text-xs text-muted">
              <ShieldCheck className="h-4 w-4 text-accent" />
              <span>Tasas calculadas directamente en tiempo real · WCAMBIOS 2.0</span>
            </footer>
          </>
        )}
      </main>
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <ClienteCalculatorView />
      </ToastProvider>
    </ThemeProvider>
  );
}
