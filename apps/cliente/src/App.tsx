import {
  formatDateTimeCL,
  getAvailableOperations,
  type CountryCode,
  type OperationMode,
  type QuoteResult,
} from '@wcambios/domain';
import {
  AppHeader,
  Button,
  CurrencyInput,
  QuoteResultCard,
  SearchableSelect,
  Spinner,
  ThemeProvider,
  ToastProvider,
  useToast,
} from '@wcambios/ui';
import { RefreshCw, ShieldCheck } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { fetchPublicMeta, requestPublicQuote, type PublicMetaResponse } from './services/publicApi.ts';

const MEMORY_KEY = 'wcambios_client_quote_state';
const MEMORY_TTL_MS = 30 * 60 * 1000;

interface SavedClientState {
  originCode: CountryCode;
  destCode: CountryCode;
  mode: OperationMode;
  amountRaw: string;
  useOfficialDollar: boolean;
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

function parseNumericInput(raw: string): number {
  if (!raw) return 0;
  // Support Spanish formatted numbers like 250.000,50 or plain 1000.50
  const hasComma = raw.includes(',');
  const cleaned = hasComma ? raw.replace(/\./g, '').replace(',', '.') : raw.replace(/,/g, '.');
  const num = Number(cleaned);
  return Number.isFinite(num) && num > 0 ? num : 0;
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
  const [amountRaw, setAmountRaw] = useState<string>(initial.amountRaw || '50000');
  const [useOfficialDollar, setUseOfficialDollar] = useState<boolean>(initial.useOfficialDollar || false);

  const [quote, setQuote] = useState<QuoteResult | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);

  const loadMeta = async () => {
    setMetaLoading(true);
    setMetaError(null);
    try {
      const data = await fetchPublicMeta();
      setMeta(data);
    } catch (err) {
      setMetaError(err instanceof Error ? err.message : 'Error de conexión');
    } finally {
      setMetaLoading(false);
    }
  };

  useEffect(() => {
    void loadMeta();
  }, []);

  // Persist 30-min state
  useEffect(() => {
    try {
      const payload: SavedClientState = {
        originCode,
        destCode,
        mode,
        amountRaw,
        useOfficialDollar,
        savedAt: Date.now(),
      };
      localStorage.setItem(MEMORY_KEY, JSON.stringify(payload));
    } catch {
      // ignore
    }
  }, [originCode, destCode, mode, amountRaw, useOfficialDollar]);

  const validDestinations = useMemo(() => {
    if (!meta) return [];
    const allowedDestCodes = new Set(
      meta.availableRoutes.filter((r) => r.originCode === originCode).map((r) => r.destCode),
    );
    return meta.destinations.filter((d) => d.code !== originCode && allowedDestCodes.has(d.code));
  }, [meta, originCode]);

  // Keep valid destination & operation on country switch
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

  const numericAmount = useMemo(() => parseNumericInput(amountRaw), [amountRaw]);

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

  const handleCopy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(label, 'success');
    } catch {
      showToast('No se pudo copiar al portapapeles', 'error');
    }
  };

  return (
    <div className="min-h-dvh bg-app pb-10 text-primary">
      <AppHeader
        title="WCAMBIOS"
        subtitle={meta ? `Actualizado: ${formatDateTimeCL(meta.publishedAt)}` : 'Cotizador de Remesas'}
        rightSlot={
          <button
            type="button"
            onClick={() => void loadMeta()}
            aria-label="Actualizar tasas"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-subtle bg-card-elevated text-muted hover:text-primary"
          >
            <RefreshCw className={`h-4 w-4 ${metaLoading ? 'animate-spin' : ''}`} />
          </button>
        }
      />

      <main className="mx-auto max-w-xl space-y-4 px-3 py-5 sm:px-4">
        {metaLoading && !meta ? (
          <Spinner label="Conectando con servidor seguro..." />
        ) : metaError ? (
          <div className="space-y-3 rounded-2xl border border-rose-500/30 bg-card p-5 text-center">
            <p className="text-sm font-medium text-rose-400">{metaError}</p>
            <Button onClick={() => void loadMeta()}>Reintentar</Button>
          </div>
        ) : (
          <>
            <section className="space-y-4 rounded-2xl border border-subtle bg-card p-4 shadow-sm sm:p-5">
              <div className="grid gap-3 sm:grid-cols-2">
                <SearchableSelect
                  label="País Origen (Envías desde)"
                  value={originCode}
                  onChange={(val) => setOriginCode(val as CountryCode)}
                  options={(meta?.origins || []).map((o) => ({
                    value: o.code,
                    label: o.name,
                    sublabel: o.currencyLabel,
                  }))}
                />
                <SearchableSelect
                  label="País Destino (Reciben en)"
                  value={destCode}
                  onChange={(val) => setDestCode(val as CountryCode)}
                  options={validDestinations.map((d) => ({
                    value: d.code,
                    label: d.name,
                    sublabel: d.currencyLabel,
                  }))}
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold uppercase tracking-wider text-muted">
                  Tipo de Operación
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
                        className={`min-h-[42px] rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
                          active ? 'bg-card text-accent shadow-xs' : 'text-muted hover:text-primary'
                        }`}
                      >
                        {op.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <CurrencyInput
                label="Monto a Cotizar"
                value={amountRaw}
                onChange={setAmountRaw}
                onClear={() => setAmountRaw('')}
                currencyCode={amountCurrencyHint}
                placeholder="Ej: 50000"
              />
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
                useOfficialDollar={useOfficialDollar}
                onToggleOfficial={setUseOfficialDollar}
                onCopy={handleCopy}
              />
            )}

            <footer className="flex items-center justify-center gap-1.5 pt-2 text-center text-xs text-muted">
              <ShieldCheck className="h-4 w-4 text-emerald-500" />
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
