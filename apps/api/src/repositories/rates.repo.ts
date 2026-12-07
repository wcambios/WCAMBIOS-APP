import type { CountryCode, MobileRechargePlan } from '@wcambios/domain';
import type { CountryRow, ExchangeRouteRow, ReferenceDollarRow } from '../types.ts';

export async function getAllCountries(db: D1Database): Promise<CountryRow[]> {
  const res = await db.prepare('SELECT * FROM countries ORDER BY display_order ASC').all<CountryRow>();
  return res.results || [];
}

export async function getAllRoutes(db: D1Database): Promise<ExchangeRouteRow[]> {
  const res = await db.prepare('SELECT * FROM exchange_routes ORDER BY id ASC').all<ExchangeRouteRow>();
  return res.results || [];
}

export async function getRoutesByOrigin(db: D1Database, originCode: CountryCode): Promise<ExchangeRouteRow[]> {
  const res = await db
    .prepare('SELECT * FROM exchange_routes WHERE origin_code = ? ORDER BY rowid ASC')
    .bind(originCode)
    .all<ExchangeRouteRow>();
  return res.results || [];
}

export async function getAllReferenceDollars(db: D1Database): Promise<ReferenceDollarRow[]> {
  const res = await db.prepare('SELECT * FROM reference_dollars').all<ReferenceDollarRow>();
  return res.results || [];
}

export async function getMobileRecharges(db: D1Database): Promise<MobileRechargePlan[]> {
  const res = await db
    .prepare('SELECT id, carrier, amount_bs, fixed_markup_clp, round_step_clp, show_in_flyer, sort_order FROM mobile_recharges ORDER BY sort_order ASC')
    .all<{
      id: number;
      carrier: 'MOVISTAR' | 'DIGITEL' | 'MOVILNET';
      amount_bs: number;
      fixed_markup_clp: number;
      round_step_clp: number;
      show_in_flyer: number;
      sort_order: number;
    }>();
  return (res.results || []).map((r) => ({
    id: r.id,
    carrier: r.carrier,
    amountBs: r.amount_bs,
    fixedMarkupClp: r.fixed_markup_clp,
    roundStepClp: r.round_step_clp,
    showInFlyer: r.show_in_flyer === 1,
    sortOrder: r.sort_order,
  }));
}

export async function getFlyerCountryNotes(
  db: D1Database,
): Promise<Record<string, { noteBox1: string; noteBox2: string }>> {
  const res = await db
    .prepare('SELECT origin_code, note_box_1, note_box_2 FROM flyer_country_notes')
    .all<{ origin_code: string; note_box_1: string; note_box_2: string }>();
  const map: Record<string, { noteBox1: string; noteBox2: string }> = {};
  for (const row of res.results || []) {
    map[row.origin_code] = { noteBox1: row.note_box_1, noteBox2: row.note_box_2 };
  }
  return map;
}

export async function clearAllManualRates(db: D1Database, now: number): Promise<void> {
  await db
    .prepare('UPDATE exchange_routes SET manual_rate = NULL, updated_at = ?')
    .bind(now)
    .run();
}
