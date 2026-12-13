-- Every leaderboard submission. rid is the run id from the signed start token,
-- so the same finished run can only be submitted once.
CREATE TABLE IF NOT EXISTS runs (
  rid        TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  ms         INTEGER NOT NULL,
  clicks     INTEGER NOT NULL,
  ip_hash    TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS runs_ip_time ON runs (ip_hash, created_at);

-- Best time per name, all time.
CREATE TABLE IF NOT EXISTS best (
  name_key   TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  ms         INTEGER NOT NULL,
  clicks     INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS best_ms ON best (ms);

-- Best time per name, per UTC day.
CREATE TABLE IF NOT EXISTS best_daily (
  day        TEXT NOT NULL,
  name_key   TEXT NOT NULL,
  name       TEXT NOT NULL,
  ms         INTEGER NOT NULL,
  clicks     INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (day, name_key)
);
CREATE INDEX IF NOT EXISTS best_daily_ms ON best_daily (day, ms);

-- Histogram of finished runs in one-second buckets (for "faster than X%").
CREATE TABLE IF NOT EXISTS buckets (
  sec INTEGER PRIMARY KEY,
  n   INTEGER NOT NULL
);

-- Simple counters: attempts, finishes.
CREATE TABLE IF NOT EXISTS counters (
  k TEXT PRIMARY KEY,
  v INTEGER NOT NULL
);
INSERT OR IGNORE INTO counters (k, v) VALUES ('attempts', 0), ('finishes', 0);
