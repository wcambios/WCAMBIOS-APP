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

export interface P2PHistoryBatchInfo {
  batch_id: string;
  new_timestamp: string;
  created_at: number;
}

export async function getP2PHistoryBatches(db: D1Database, limit = 120): Promise<P2PHistoryBatchInfo[]> {
  const res = await db
    .prepare(
      `SELECT batch_id, MAX(new_timestamp) AS new_timestamp, MAX(created_at) AS created_at
       FROM p2p_history
       GROUP BY batch_id
       ORDER BY created_at DESC, MAX(id) DESC
       LIMIT ?`,
    )
    .bind(limit)
    .all<P2PHistoryBatchInfo>();
  return res.results || [];
}

export async function getP2PHistoryBatchesByDate(
  db: D1Database,
  dateDDMMYYYY: string,
  limit = 120,
): Promise<P2PHistoryBatchInfo[]> {
  const res = await db
    .prepare(
      `SELECT batch_id, MAX(new_timestamp) AS new_timestamp, MAX(created_at) AS created_at
       FROM p2p_history
       WHERE new_timestamp LIKE ?
       GROUP BY batch_id
       ORDER BY created_at DESC, MAX(id) DESC
       LIMIT ?`,
    )
    .bind(`${dateDDMMYYYY}%`, limit)
    .all<P2PHistoryBatchInfo>();
  return res.results || [];
}

export async function getP2PHistoryBatchesByDateRange(
  db: D1Database,
  startMs: number,
  endMs: number,
  limit = 300,
): Promise<P2PHistoryBatchInfo[]> {
  const res = await db
    .prepare(
      `SELECT batch_id, MAX(new_timestamp) AS new_timestamp, MAX(created_at) AS created_at
       FROM p2p_history
       WHERE created_at >= ? AND created_at <= ?
       GROUP BY batch_id
       ORDER BY created_at DESC, MAX(id) DESC
       LIMIT ?`,
    )
    .bind(startMs, endMs, limit)
    .all<P2PHistoryBatchInfo>();
  return res.results || [];
}

export async function getP2PHistoryDates(db: D1Database): Promise<string[]> {
  const res = await db
    .prepare(
      `SELECT DISTINCT substr(new_timestamp, 1, 10) AS date_str, MAX(created_at) AS max_created
       FROM p2p_history
       WHERE length(new_timestamp) >= 10
       GROUP BY date_str
       ORDER BY max_created DESC`,
    )
    .all<{ date_str: string }>();
  return (res.results || []).map((r) => r.date_str).filter(Boolean);
}

export async function getP2PHistoryByBatch(db: D1Database, batchId: string): Promise<P2PHistoryRow[]> {
  const res = await db
    .prepare('SELECT * FROM p2p_history WHERE batch_id = ? ORDER BY id ASC')
    .bind(batchId)
    .all<P2PHistoryRow>();
  return res.results || [];
}

export async function getP2PHistoryByDateRange(
  db: D1Database,
  startMs: number,
  endMs: number,
): Promise<P2PHistoryRow[]> {
  const res = await db
    .prepare('SELECT * FROM p2p_history WHERE created_at >= ? AND created_at <= ? ORDER BY created_at ASC, id ASC')
    .bind(startMs, endMs)
    .all<P2PHistoryRow>();
  return res.results || [];
}

export async function getAllP2PHistoryOrdered(db: D1Database, limit = 1600): Promise<P2PHistoryRow[]> {
  const res = await db
    .prepare('SELECT * FROM p2p_history ORDER BY created_at ASC, id ASC LIMIT ?')
    .bind(limit)
    .all<P2PHistoryRow>();
  return res.results || [];
}

export async function getLatestP2PHistory(db: D1Database): Promise<P2PHistoryRow[]> {
  const latest = await db
    .prepare('SELECT batch_id FROM p2p_history ORDER BY id DESC LIMIT 1')
    .first<{ batch_id: string }>();
  if (!latest?.batch_id) return [];
  return getP2PHistoryByBatch(db, latest.batch_id);
}

export async function deleteAllSavedAccounts(db: D1Database): Promise<void> {
  await db.prepare('DELETE FROM saved_accounts').run();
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
