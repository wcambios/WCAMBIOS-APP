import type {
  CalcMode,
  CountryCode,
  DynamicDollarEntry,
  DynamicRechargeEntry,
} from '@wcambios/domain';

export interface AppBindings {
  DB: D1Database;
  KV: KVNamespace;
  MASTER_ADMIN_KEY: string;
  PIN_GENERAL: string;
  PIN_PERU: string;
  JWT_SECRET: string;
  BINANCE_RELAY_URL?: string;
  BCV_RELAY_URL?: string;
  BINANCE_RELAY_SECRET?: string;
  BINANCE_RELAY_REGION?: string;
  SUPABASE_KEEPALIVE_URL?: string;
  SUPABASE_KEEPALIVE_KEY?: string;
}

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

export interface PublicRatesSnapshot {
  publishedAt: number;
  adsUpdatedAt?: number;
  veDollars?: {
    parallel: number;
    euro: number;
    official: number;
  };
  referenceDollars?: DynamicDollarEntry[];
  flyerNotes?: Partial<Record<CountryCode, { noteBox1: string; noteBox2: string }>>;
  mobileRecharges?: DynamicRechargeEntry[];
  routes: Record<
    string,
    {
      originCode: CountryCode;
      destCode: CountryCode;
      rate: number;
      decimals?: number;
      calcMode?: CalcMode;
      parallelDollar: number;
      officialDollar: number;
      euroDollar?: number;
      minAmountLabel: string;
      rateUnitLabel: string;
    }
  >;
}
