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

export async function getLatestP2PHistory(db: D1Database): Promise<P2PHistoryRow[]> {
  const latest = await db
    .prepare('SELECT batch_id FROM p2p_history ORDER BY id DESC LIMIT 1')
    .first<{ batch_id: string }>();
  if (!latest?.batch_id) return [];
  const res = await db
    .prepare('SELECT * FROM p2p_history WHERE batch_id = ? ORDER BY id ASC')
    .bind(latest.batch_id)
    .all<P2PHistoryRow>();
  return res.results || [];
}

export async function getSavedAccounts(db: D1Database): Promise<SavedAccountRow[]> {
  const res = await db
    .prepare('SELECT * FROM saved_accounts ORDER BY title COLLATE NOCASE ASC')
    .all<SavedAccountRow>();
  return res.results || [];
}

export async function getSystemStates(db: D1Database): Promise<Record<string, string>> {
  const res = await db.prepare('SELECT key, value FROM system_state').all<{ key: string; value: string }>();
  const map: Record<string, string> = {};
  for (const row of res.results || []) {
    map[row.key] = row.value;
  }
  return map;
}

export async function setSystemState(db: D1Database, key: string, value: string, now = Date.now()): Promise<void> {
  await db
    .prepare('INSERT OR REPLACE INTO system_state (key, value, updated_at) VALUES (?, ?, ?)')
    .bind(key, value, now)
    .run();
}
