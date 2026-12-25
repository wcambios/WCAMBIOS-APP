import type { CountryCode } from '@wcambios/domain';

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
  /** Diferencia estilo BD BINANCE: precioFilaAnterior - precioActual (null en la primera fila) */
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

export interface UnstableCronAlertPayload {
  alertId: string;
  timestamp: string;
  createdAt: number;
  reason: string;
  items: Array<{
    code: CountryCode;
    name: string;
    side: 'BUY' | 'SELL';
    found: number;
    required: number;
    reason: string;
  }>;
}

function detailKey(source: BinanceDetailSource): string {
  return source === 'unstable' ? 'BINANCE_LAST_DETAIL:unstable' : 'BINANCE_LAST_DETAIL:manual';
}

export async function putBinanceRunDetail(
  kv: KVNamespace | undefined,
  source: BinanceDetailSource,
  snapshot: BinanceRunDetailSnapshot,
): Promise<void> {
  if (!kv) return;
  await kv.put(detailKey(source), JSON.stringify(snapshot));
}

export async function getBinanceRunDetail(
  kv: KVNamespace | undefined,
  source: BinanceDetailSource,
): Promise<BinanceRunDetailSnapshot | null> {
  if (!kv) return null;
  return kv.get<BinanceRunDetailSnapshot>(detailKey(source), 'json');
}
