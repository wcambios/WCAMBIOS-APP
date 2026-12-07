-- WCAMBIOS 2.0 Normalized D1 Schema

CREATE TABLE IF NOT EXISTS countries (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  currency_code TEXT NOT NULL,
  currency_label TEXT NOT NULL,
  display_order INTEGER NOT NULL,
  is_origin INTEGER DEFAULT 0,
  is_destination INTEGER DEFAULT 1,
  calc_regime TEXT NOT NULL,
  min_send_amount REAL NOT NULL,
  usdt_spread REAL DEFAULT 0,
  p2p_pages INTEGER DEFAULT 10,
  p2p_pay_types TEXT DEFAULT '',
  p2p_decimals INTEGER DEFAULT 3,
  p2p_sigma REAL DEFAULT 1.0,
  p2p_buy_prev REAL,
  p2p_buy_current REAL,
  p2p_sell_prev REAL,
  p2p_sell_current REAL,
  usdt_buy_price REAL,
  usdt_sell_price REAL,
  general_profit_pct REAL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS exchange_routes (
  id TEXT PRIMARY KEY,
  origin_code TEXT NOT NULL REFERENCES countries(code),
  dest_code TEXT NOT NULL REFERENCES countries(code),
  individual_profit_pct REAL NOT NULL,
  decimals INTEGER NOT NULL,
  auto_rate REAL,
  manual_rate REAL,
  draft_rate REAL,
  effective_profit_pct REAL,
  published_rate REAL,
  min_amount_label TEXT NOT NULL,
  rate_unit_label TEXT NOT NULL,
  is_published INTEGER DEFAULT 1,
  published_at INTEGER,
  updated_at INTEGER NOT NULL,
  UNIQUE(origin_code, dest_code)
);

CREATE TABLE IF NOT EXISTS reference_dollars (
  country_code TEXT PRIMARY KEY REFERENCES countries(code),
  parallel_rate REAL NOT NULL,
  official_rate REAL NOT NULL,
  parallel_source TEXT NOT NULL,
  official_source TEXT NOT NULL,
  manual_override INTEGER DEFAULT 0,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS mobile_recharges (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  carrier TEXT NOT NULL,
  amount_bs REAL NOT NULL,
  fixed_markup_clp REAL DEFAULT 400,
  round_step_clp REAL DEFAULT 100,
  show_in_flyer INTEGER DEFAULT 1,
  sort_order INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS flyer_country_notes (
  origin_code TEXT PRIMARY KEY REFERENCES countries(code),
  note_box_1 TEXT NOT NULL,
  note_box_2 TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS p2p_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  batch_id TEXT NOT NULL,
  country_code TEXT NOT NULL,
  buy_prev REAL,
  buy_new REAL,
  buy_diff REAL,
  buy_diff_pct REAL,
  buy_outliers_text TEXT DEFAULT '',
  sell_prev REAL,
  sell_new REAL,
  sell_diff REAL,
  sell_diff_pct REAL,
  sell_outliers_text TEXT DEFAULT '',
  prev_timestamp TEXT,
  new_timestamp TEXT,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS saved_accounts (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  account_number TEXT DEFAULT '',
  document_number TEXT DEFAULT '',
  holder_name TEXT DEFAULT '',
  bank_name TEXT DEFAULT '',
  account_type TEXT DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS system_state (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
