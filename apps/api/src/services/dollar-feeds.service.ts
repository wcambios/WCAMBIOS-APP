import { truncDecimals } from '@wcambios/domain';
import { getAllReferenceDollars } from '../repositories/rates.repo.ts';
import { fetchVesTop5ParallelDetailed, type BinanceRelayOptions } from './binance-p2p.service.ts';

export interface DollarRefreshWarning {
  countryCode: 'VE';
  source: string;
  status?: number;
  detail: string;
  fallbackApplied: string;
}

export interface RefreshReferenceDollarsResult {
  rates: Record<string, { parallel: number; official: number; euro: number }>;
  warnings: DollarRefreshWarning[];
}

async function fetchJsonNumber(
  url: string,
  extractor: (data: unknown) => number | null,
  fetchFn: typeof fetch,
): Promise<number | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetchFn(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = await res.json();
    const num = extractor(data);
    return typeof num === 'number' && Number.isFinite(num) && num > 0 ? num : null;
  } catch {
    return null;
  }
}

export async function refreshReferenceDollars(
  db: D1Database,
  relayOptions?: BinanceRelayOptions & { fetchFn?: typeof fetch },
): Promise<RefreshReferenceDollarsResult> {
  const existing = await getAllReferenceDollars(db);
  const byCountry = new Map(existing.map((r) => [r.country_code, r]));
  const fetchFn = relayOptions?.fetchFn ?? ((input, init) => globalThis.fetch(input, init));

  const [veBcv, veEuroBcv, veParaleloRes, veParaleloApi, coTrm, arBlue, arOficial, clUsd, pePen] = await Promise.all([
    fetchJsonNumber('https://ve.dolarapi.com/v1/dolares/oficial', (d) => Number((d as { promedio?: number })?.promedio), fetchFn),
    fetchJsonNumber('https://ve.dolarapi.com/v1/euros/oficial', (d) => Number((d as { promedio?: number })?.promedio), fetchFn),
    fetchVesTop5ParallelDetailed(relayOptions),
    fetchJsonNumber('https://ve.dolarapi.com/v1/dolares/paralelo', (d) => Number((d as { promedio?: number })?.promedio), fetchFn),
    fetchJsonNumber('https://co.dolarapi.com/v1/trm', (d) => Number((d as { valor?: number })?.valor), fetchFn),
    fetchJsonNumber('https://dolarapi.com/v1/dolares/blue', (d) => Number((d as { venta?: number })?.venta), fetchFn),
    fetchJsonNumber('https://dolarapi.com/v1/dolares/oficial', (d) => Number((d as { venta?: number })?.venta), fetchFn),
    fetchJsonNumber(
      'https://cl.dolarapi.com/v1/cotizaciones/usd',
      (d) => {
        const obj = d as { venta?: number; ultimoCierre?: number; compra?: number };
        return Number(obj?.venta || obj?.ultimoCierre || obj?.compra);
      },
      fetchFn,
    ),
    fetchJsonNumber('https://open.er-api.com/v6/latest/USD', (d) => Number((d as { rates?: { PEN?: number } })?.rates?.PEN), fetchFn),
  ]);

  const now = Date.now();
  const warnings: DollarRefreshWarning[] = [];
  const veRow = byCountry.get('VE');
  let veParallelRate: number | null = null;
  let veParallelSource: string | undefined;

  if (!veRow || veRow.manual_override !== 1) {
    if (veParaleloRes.rate !== null) {
      veParallelRate = veParaleloRes.rate;
      veParallelSource = 'Paralelo (Binance)';
    } else {
      veParallelRate = veParaleloApi;
      veParallelSource =
        veParaleloApi !== null
          ? 'Paralelo (Monitor)'
          : veRow?.parallel_source === 'Monitor dólar'
            ? 'Paralelo (Monitor)'
            : veRow?.parallel_source;
      warnings.push({
        countryCode: 'VE',
        source: 'Binance P2P (Paralelo VE Top-5)',
        status: veParaleloRes.status,
        detail: veParaleloRes.error || 'Sin respuesta válida de Binance P2P',
        fallbackApplied: veParaleloApi !== null ? 'Paralelo (Monitor)' : 'Último valor guardado',
      });
    }
  }

  const updates: Array<{
    code: 'VE' | 'CO' | 'AR' | 'CL' | 'PE';
    parallel: number | null;
    official: number | null;
    euro: number | null;
    parallelSource?: string;
  }> = [
    {
      code: 'VE',
      parallel: veParallelRate,
      official: veBcv !== null ? truncDecimals(veBcv, 2) : null,
      euro: veEuroBcv !== null ? truncDecimals(veEuroBcv, 2) : null,
      parallelSource: veParallelSource,
    },
    { code: 'CO', parallel: coTrm !== null ? truncDecimals(coTrm, 2) : null, official: coTrm !== null ? truncDecimals(coTrm, 2) : null, euro: null },
    { code: 'AR', parallel: arBlue, official: arOficial, euro: null },
    { code: 'CL', parallel: clUsd, official: clUsd, euro: null },
    { code: 'PE', parallel: pePen !== null ? truncDecimals(pePen, 4) : null, official: pePen !== null ? truncDecimals(pePen, 4) : null, euro: null },
  ];

  const statements: D1PreparedStatement[] = [];
  const result: Record<string, { parallel: number; official: number; euro: number }> = {};

  for (const row of existing) {
    result[row.country_code] = {
      parallel: row.parallel_rate,
      official: row.official_rate,
      euro: row.euro_rate ?? 0,
    };
  }

  for (const upd of updates) {
    const current = byCountry.get(upd.code);
    if (!current || current.manual_override === 1) continue;

    const nextParallel = upd.parallel ?? current.parallel_rate;
    const nextOfficial = upd.official ?? current.official_rate;
    const nextEuro = upd.euro ?? (current.euro_rate ?? 0);
    const nextSource = upd.parallelSource ?? current.parallel_source;
    result[upd.code] = { parallel: nextParallel, official: nextOfficial, euro: nextEuro };

    if (
      nextParallel !== current.parallel_rate ||
      nextOfficial !== current.official_rate ||
      nextEuro !== (current.euro_rate ?? 0) ||
      nextSource !== current.parallel_source
    ) {
      statements.push(
        db
          .prepare(
            'UPDATE reference_dollars SET parallel_rate = ?, official_rate = ?, euro_rate = ?, parallel_source = ?, updated_at = ? WHERE country_code = ?',
          )
          .bind(nextParallel, nextOfficial, nextEuro, nextSource, now, upd.code),
      );
    }
  }

  if (statements.length > 0) {
    await db.batch(statements);
  }

  return { rates: result, warnings };
}
