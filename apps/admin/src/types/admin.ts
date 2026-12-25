import type { CalcMode, CountryCode, MobileRechargePlan } from '@wcambios/domain';

export type AdminTab =
  | 'calculator'
  | 'updater'
  | 'flyers'
  | 'classic-flyers'
  | 'ads-manager'
  | 'formatter'
  | 'daily-rates'
  | 'settings-dollars'
  | 'settings-recharges'
  | 'settings-flyers'
  | 'settings-p2p'
  | 'settings-config'
  | 'trading';

export interface CountryRow {
  code: CountryCode;
  name: string;
  currency_code: string;
  currency_label: string;
  display_order: number;
  is_origin: number;
  is_destination: number;
  calc_regime: 'VE_DUAL' | 'STANDARD_FIAT' | 'USD_INVERTED';
  min_send_amount: number;
  usdt_spread: number;
  p2p_pages: number;
  p2p_pay_types: string;
  p2p_decimals: number;
  p2p_sigma: number;
  p2p_buy_prev: number | null;
  p2p_buy_current: number | null;
  p2p_sell_prev: number | null;
  p2p_sell_current: number | null;
  usdt_buy_price: number | null;
  usdt_sell_price: number | null;
  general_profit_pct: number | null;
  updated_at: number;
}

export interface ExchangeRouteRow {
  id: string;
  origin_code: CountryCode;
  dest_code: CountryCode;
  individual_profit_pct: number;
  decimals: number;
  calc_mode?: CalcMode;
  published_calc_mode?: CalcMode;
  auto_rate: number | null;
  manual_rate: number | null;
  draft_rate: number | null;
  effective_profit_pct: number | null;
  published_rate: number | null;
  min_amount_label: string;
  rate_unit_label: string;
  is_published: number;
  published_at: number | null;
  updated_at: number;
}

export interface ReferenceDollarRow {
  country_code: CountryCode;
  parallel_rate: number;
  official_rate: number;
  euro_rate: number;
  parallel_source: string;
  official_source: string;
  euro_source: string;
  manual_override: number;
  updated_at: number;
}

export interface P2PHistoryBatchInfo {
  batch_id: string;
  new_timestamp: string;
  created_at: number;
}

export interface P2PSyncFailure {
  code: CountryCode;
  name: string;
  side: 'BUY' | 'SELL';
  found: number;
  required: number;
  reason: string;
}

export interface UnstableStatus {
  active: boolean;
  intervalMinutes: number;
  lastRun: number;
  activatedAt: number;
  deactivatedAt: number;
}

export interface UnstableCronAlert {
  alertId: string;
  timestamp: string;
  createdAt: number;
  reason: string;
  items: P2PSyncFailure[];
}

export type BinanceDetailSource = 'manual' | 'unstable';

export interface BinanceAdDetailRow {
  position: number;
  countryCode: CountryCode;
  side: 'BUY' | 'SELL';
  price: number;
  surplusAmount: number;
  asset: string;
  nickName: string;
  tradeMethods: string;
  isMerchant: boolean;
  minSingleTransAmount: number;
  maxSingleTransAmount: number;
  fiatUnit: string;
  equivalentUsd: number;
  diffFromPrev: number | null;
  isOutlier: boolean;
}

export interface BinanceCountryDetailSnapshot {
  code: CountryCode;
  name: string;
  fiat: string;
  minSendAmount: number;
  p2pPages: number;
  p2pSigma: number;
  p2pDecimals: number;
  buyPrev: number | null;
  buyNew: number | null;
  buyCandidateAvg: number | null;
  buySampleCount: number;
  buyOutliers: number[];
  buyError?: string;
  sellPrev: number | null;
  sellNew: number | null;
  sellCandidateAvg: number | null;
  sellSampleCount: number;
  sellOutliers: number[];
  sellError?: string;
  status: 'complete' | 'partial' | 'accepted_partial' | 'kept_previous';
  buyAds: BinanceAdDetailRow[];
  sellAds: BinanceAdDetailRow[];
}

export interface BinanceRunDetailSnapshot {
  source: BinanceDetailSource;
  batchId: string;
  startedAt: string;
  finishedAt: string;
  durationSec: number;
  createdAt: number;
  prevTimestamp: string;
  countries: BinanceCountryDetailSnapshot[];
}

export interface PartialCountryInfo {
  code: CountryCode;
  name: string;
  fiat: string;
  buySampleCount: number;
  sellSampleCount: number;
  buyRequired: number;
  sellRequired: number;
  buyPrev: number | null;
  sellPrev: number | null;
  buyCandidateAvg: number | null;
  sellCandidateAvg: number | null;
  buyOutliers: number[];
  sellOutliers: number[];
  buyError?: string;
  sellError?: string;
  canAccept: boolean;
}

export interface P2PHistoryRow {
  id: number;
  batch_id: string;
  country_code: string;
  buy_prev: number | null;
  buy_new: number | null;
  buy_diff: number | null;
  buy_diff_pct: number | null;
  buy_outliers_text: string;
  sell_prev: number | null;
  sell_new: number | null;
  sell_diff: number | null;
  sell_diff_pct: number | null;
  sell_outliers_text: string;
  prev_timestamp: string;
  new_timestamp: string;
  created_at: number;
}

export interface SavedAccountRow {
  id: string;
  title: string;
  account_number: string;
  document_number: string;
  holder_name: string;
  bank_name: string;
  account_type: string;
  created_at: string;
}

export interface FlyersPayloadData {
  title: 'TASA DEL DÍA' | 'ACTUALIZACIÓN';
  dateLabel: string;
  countryFlyers: Array<{
    slug: string;
    originCode: 'CL' | 'VE' | 'CO' | 'PE';
    rates: Array<{ destCode: CountryCode; rate: number; formattedRate: string; decimals: number }>;
    noteBox1: string;
    noteBox2: string;
  }>;
  rechargeSlide: {
    slug: string;
    clVeRate: number;
    columns: Record<'MOVISTAR' | 'DIGITEL' | 'MOVILNET', string>;
  };
  aVenezuelaSlide: {
    slug: string;
    coVeRate: number;
    clVeRate: number;
    peVeRate: number;
    formatted: { CO_VE: string; CL_VE: string; PE_VE: string };
  };
  storedMetadata: Record<string, { slug: string; title: string; sizeBytes: number; updatedAt: number }>;
}

export interface SettingsPayload {
  referenceDollars: ReferenceDollarRow[];
  mobileRecharges: MobileRechargePlan[];
  countries: CountryRow[];
  flyerNotes: Record<string, { noteBox1: string; noteBox2: string }>;
}
