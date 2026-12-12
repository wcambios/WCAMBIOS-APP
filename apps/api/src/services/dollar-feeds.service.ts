import { truncDecimals } from '@wcambios/domain';
import { getAllReferenceDollars } from '../repositories/rates.repo.ts';
import { fetchVesTop5Parallel } from './binance-p2p.service.ts';

async function fetchJsonNumber(url: string, extractor: (data: unknown) => number | null): Promise<number | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(url, {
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
): Promise<Record<string, { parallel: number; official: number; euro: number }>> {
  const existing = await getAllReferenceDollars(db);
  const byCountry = new Map(existing.map((r) => [r.country_code, r]));

  const [veBcv, veEuroBcv, veParaleloP2p, veParaleloApi, coTrm, arBlue, arOficial, clUsd, pePen] = await Promise.all([
    fetchJsonNumber('https://ve.dolarapi.com/v1/dolares/oficial', (d) => Number((d as { promedio?: number })?.promedio)),
    fetchJsonNumber('https://ve.dolarapi.com/v1/euros/oficial', (d) => Number((d as { promedio?: number })?.promedio)),
    fetchVesTop5Parallel(),
    fetchJsonNumber('https://ve.dolarapi.com/v1/dolares/paralelo', (d) => Number((d as { promedio?: number })?.promedio)),
    fetchJsonNumber('https://co.dolarapi.com/v1/trm', (d) => Number((d as { valor?: number })?.valor)),
    fetchJsonNumber('https://dolarapi.com/v1/dolares/blue', (d) => Number((d as { venta?: number })?.venta)),
    fetchJsonNumber('https://dolarapi.com/v1/dolares/oficial', (d) => Number((d as { venta?: number })?.venta)),
    fetchJsonNumber('https://cl.dolarapi.com/v1/cotizaciones/usd', (d) => {
      const obj = d as { venta?: number; ultimoCierre?: number; compra?: number };
      return Number(obj?.venta || obj?.ultimoCierre || obj?.compra);
    }),
    fetchJsonNumber('https://open.er-api.com/v6/latest/USD', (d) => Number((d as { rates?: { PEN?: number } })?.rates?.PEN)),
  ]);

  const now = Date.now();
  const updates: Array<{
    code: 'VE' | 'CO' | 'AR' | 'CL' | 'PE';
    parallel: number | null;
    official: number | null;
    euro: number | null;
  }> = [
    {
      code: 'VE',
      parallel: veParaleloP2p ?? veParaleloApi,
      official: veBcv !== null ? truncDecimals(veBcv, 2) : null,
      euro: veEuroBcv !== null ? truncDecimals(veEuroBcv, 2) : null,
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
    result[upd.code] = { parallel: nextParallel, official: nextOfficial, euro: nextEuro };

    if (
      nextParallel !== current.parallel_rate ||
      nextOfficial !== current.official_rate ||
      nextEuro !== (current.euro_rate ?? 0)
    ) {
      statements.push(
        db
          .prepare(
            'UPDATE reference_dollars SET parallel_rate = ?, official_rate = ?, euro_rate = ?, updated_at = ? WHERE country_code = ?',
          )
          .bind(nextParallel, nextOfficial, nextEuro, now, upd.code),
      );
    }
  }

  if (statements.length > 0) {
    await db.batch(statements);
  }

  return result;
}
