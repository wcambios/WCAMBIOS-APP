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
  DailyRatesBoard,
  DynamicAdsGallery,
  ExchangeRateSelector,
  LaunchSplash,
  LoadingOverlay,
  OperationTypeSelector,
  QuoteResultCard,
  SearchableSelect,
  Spinner,
  SwapButton,
  ThemeProvider,
  ToastProvider,
  copyToClipboard,
  setCachedBrandLogoVersion,
  setCachedBrandSplashConfig,
  useToast,
} from '@wcambios/ui';
import { Calculator, Image as ImageIcon, ListChecks, RefreshCw, ShieldCheck } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  API_BASE,
  fetchPublicAds,
  fetchPublicDailyRates,
  fetchPublicMeta,
  requestPublicQuote,
  type PublicAdsResponse,
  type PublicDailyRatesResponse,
  type PublicMetaResponse,
} from './services/publicApi.ts';

type ClientTab = 'ads' | 'calculator' | 'rates';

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

  const [tab, setTab] = useState<ClientTab>('calculator');
  const [meta, setMeta] = useState<PublicMetaResponse | null>(null);
  const [metaLoading, setMetaLoading] = useState(true);
  const [metaError, setMetaError] = useState<string | null>(null);
  const [adsData, setAdsData] = useState<PublicAdsResponse | null>(null);
  const [adsLoading, setAdsLoading] = useState(false);
  const [dailyRatesData, setDailyRatesData] = useState<PublicDailyRatesResponse | null>(null);
  const [dailyRatesLoading, setDailyRatesLoading] = useState(false);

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

  const loadAds = useCallback(async () => {
    setAdsLoading(true);
    try {
      const data = await fetchPublicAds();
      setAdsData(data);
    } catch {
      // mantener datos previos si falla recarga en segundo plano
    } finally {
      setAdsLoading(false);
    }
  }, []);

  const loadDailyRates = useCallback(async () => {
    setDailyRatesLoading(true);
    try {
      const data = await fetchPublicDailyRates();
      setDailyRatesData(data);
    } catch {
      // mantener datos previos si falla recarga en segundo plano
    } finally {
      setDailyRatesLoading(false);
    }
  }, []);

  const loadMeta = async (notify = false) => {
    setMetaLoading(true);
    setMetaError(null);
    try {
      const data = await fetchPublicMeta();
      setMeta(data);
      setCachedBrandLogoVersion(API_BASE, data.brandLogoUpdatedAt || 0);
      if (data.brandSplash) setCachedBrandSplashConfig(API_BASE, data.brandSplash);
      void Promise.all([loadAds(), loadDailyRates()]);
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

  const selectTab = (nextTab: ClientTab) => {
    setTab(nextTab);
    if (nextTab === 'ads') void loadAds();
    if (nextTab === 'rates') void loadDailyRates();
    window.scrollTo({ top: 0 });
  };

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

  const adsCount = adsData?.campaigns.length ?? meta?.publicAdsCount ?? 0;

  return (
    <div className="min-h-dvh bg-app pt-[calc(49px+env(safe-area-inset-top))] pb-[calc(45px+env(safe-area-inset-bottom))] text-primary sm:pb-[49px]">
      <LaunchSplash ready={!metaLoading || meta !== null || metaError !== null} />
      <LoadingOverlay
        open={metaLoading || adsLoading || dailyRatesLoading}
        label={
          adsLoading
            ? 'Cargando publicidades vigentes...'
            : dailyRatesLoading
              ? 'Cargando tasas del día...'
              : 'Sincronizando tasas con el servidor...'
        }
      />
      <AppHeader
        title="WCAMBIOS"
        onLogoClick={() => void loadMeta(true)}
        logoSpinning={quoteLoading}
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
          <div className="space-y-3 rounded-lg border border-rose-500/30 bg-card p-5 text-center">
            <p className="text-sm font-medium text-rose-400">{metaError}</p>
            <Button onClick={() => void loadMeta(true)}>Reintentar</Button>
          </div>
        ) : tab === 'ads' ? (
          adsData ? (
            <DynamicAdsGallery
              mode="client"
              campaigns={adsData.campaigns}
              dynamicContext={adsData.dynamicContext}
              apiBase={API_BASE}
              containerClassName="flex h-[calc(100dvh-105px-env(safe-area-inset-top)-env(safe-area-inset-bottom))] flex-col gap-1.5 sm:h-[calc(100dvh-124px)] sm:gap-2.5"
            />
          ) : (
            <Spinner label="Cargando publicidades vigentes..." />
          )
        ) : tab === 'rates' ? (
          dailyRatesData ? (
            <DailyRatesBoard
              routes={dailyRatesData.routes.map((r) => ({
                id: `${r.originCode}_${r.destCode}`,
                originCode: r.originCode,
                destCode: r.destCode,
                rate: r.rate,
                decimals: r.decimals,
                minAmountLabel: r.minAmountLabel,
                rateUnitLabel: r.rateUnitLabel,
              }))}
              referenceDollars={dailyRatesData.referenceDollars}
              lastPublishedAt={dailyRatesData.publishedAt}
              containerClassName="flex h-[calc(100dvh-105px-env(safe-area-inset-top)-env(safe-area-inset-bottom))] flex-col gap-1.5 sm:h-[calc(100dvh-124px)] sm:gap-2.5"
            />
          ) : (
            <Spinner label="Cargando tasas del día..." />
          )
        ) : (
          <>
            <section className="space-y-3 rounded-lg surface-card p-[5px] sm:space-y-4 sm:p-5">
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
                <SwapButton disabled={!canSwap} onClick={handleSwap} title="Invertir origen y destino" />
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

              <OperationTypeSelector
                label="TIPO DE OPERACIÓN"
                value={mode}
                options={availableOps}
                onChange={setMode}
              />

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

            {quoteError && !quoteLoading && (
              <div className="rounded-lg border border-rose-500/30 bg-card p-4 text-center text-sm text-rose-400">
                {quoteError}
              </div>
            )}
            {quote && (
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

      <nav className="fixed right-0 bottom-0 left-0 z-40 border-t border-subtle bg-card pt-[6px] pb-[calc(2px+env(safe-area-inset-bottom))] shadow-[0_-4px_12px_rgba(0,0,0,0.08)] sm:py-[6px]">
        <div className="mx-auto grid max-w-4xl grid-cols-3 items-center px-1">
          <button
            type="button"
            onClick={() => selectTab('ads')}
            className={`relative flex min-h-[36px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-md text-[11px] leading-tight font-bold transition ${
              tab === 'ads' ? 'text-accent' : 'text-muted hover:text-primary'
            }`}
          >
            <div className="relative">
              <ImageIcon className="h-5 w-5" />
              {adsCount > 0 && (
                <span className="absolute -top-1 -right-2.5 inline-flex min-w-[16px] items-center justify-center rounded-full bg-[#2548E8] px-1 text-[9px] font-extrabold text-white tabular-nums">
                  {adsCount}
                </span>
              )}
            </div>
            <span>Publicidad</span>
          </button>

          <button
            type="button"
            onClick={() => selectTab('calculator')}
            className={`flex min-h-[36px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-md text-[11px] leading-tight font-bold transition ${
              tab === 'calculator' ? 'text-accent' : 'text-muted hover:text-primary'
            }`}
          >
            <Calculator className="h-5 w-5" />
            <span>Cotizar</span>
          </button>

          <button
            type="button"
            onClick={() => selectTab('rates')}
            className={`flex min-h-[36px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-md text-[11px] leading-tight font-bold transition ${
              tab === 'rates' ? 'text-accent' : 'text-muted hover:text-primary'
            }`}
          >
            <ListChecks className="h-5 w-5" />
            <span>Tasas</span>
          </button>
        </div>
      </nav>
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
