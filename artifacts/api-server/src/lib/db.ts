import Database from "better-sqlite3";
import path from "path";

const DB_PATH =
  process.env["DB_PATH"] ?? path.resolve("/home/runner/workspace", "mt5.db");

const db = new Database(DB_PATH);

db.pragma("journal_mode = WAL");
db.pragma("synchronous = NORMAL");
db.pragma("foreign_keys = ON");

db.exec(`
  CREATE TABLE IF NOT EXISTS ea_live_data (
    id               INTEGER PRIMARY KEY CHECK (id = 1),
    balance          REAL    NOT NULL DEFAULT 0,
    equity           REAL    NOT NULL DEFAULT 0,
    free_margin      REAL    NOT NULL DEFAULT 0,
    margin_level     REAL    NOT NULL DEFAULT 0,
    daily_pnl        REAL    NOT NULL DEFAULT 0,
    total_trades     INTEGER NOT NULL DEFAULT 0,
    win_trades       INTEGER NOT NULL DEFAULT 0,
    win_rate         REAL    NOT NULL DEFAULT 0,
    dynamic_risk     REAL    NOT NULL DEFAULT 1,
    is_running       INTEGER NOT NULL DEFAULT 0,
    symbol           TEXT,
    magic            INTEGER,
    server_time      TEXT,
    last_updated     INTEGER NOT NULL DEFAULT 0,
    starting_balance REAL    NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS positions (
    ticket        INTEGER PRIMARY KEY,
    symbol        TEXT    NOT NULL,
    type          TEXT    NOT NULL,
    lots          REAL    NOT NULL,
    open_price    REAL    NOT NULL,
    current_price REAL    NOT NULL,
    stop_loss     REAL    NOT NULL DEFAULT 0,
    take_profit   REAL    NOT NULL DEFAULT 0,
    profit        REAL    NOT NULL DEFAULT 0,
    profit_pips   REAL    NOT NULL DEFAULT 0,
    open_time     TEXT    NOT NULL,
    comment       TEXT
  );

  CREATE TABLE IF NOT EXISTS history (
    ticket      INTEGER PRIMARY KEY,
    symbol      TEXT    NOT NULL,
    type        TEXT    NOT NULL,
    lots        REAL    NOT NULL,
    open_price  REAL    NOT NULL,
    close_price REAL    NOT NULL,
    profit      REAL    NOT NULL,
    pips        REAL    NOT NULL DEFAULT 0,
    open_time   TEXT    NOT NULL,
    close_time  TEXT    NOT NULL,
    comment     TEXT,
    created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS signals (
    id          TEXT PRIMARY KEY,
    type        TEXT    NOT NULL,
    symbol      TEXT,
    lots        REAL,
    stop_loss   REAL,
    take_profit REAL,
    ticket      INTEGER,
    status      TEXT    NOT NULL DEFAULT 'pending',
    created_at  TEXT    NOT NULL,
    note        TEXT
  );

  CREATE TABLE IF NOT EXISTS ea_config (
    id                  INTEGER PRIMARY KEY CHECK (id = 1),
    magic_number        INTEGER NOT NULL DEFAULT 202501,
    ma_fast_period      INTEGER NOT NULL DEFAULT 10,
    ma_slow_period      INTEGER NOT NULL DEFAULT 50,
    rsi_period          INTEGER NOT NULL DEFAULT 14,
    rsi_oversold        REAL    NOT NULL DEFAULT 30,
    rsi_overbought      REAL    NOT NULL DEFAULT 70,
    bb_period           INTEGER NOT NULL DEFAULT 20,
    bb_deviation        REAL    NOT NULL DEFAULT 2.0,
    macd_fast           INTEGER NOT NULL DEFAULT 12,
    macd_slow           INTEGER NOT NULL DEFAULT 26,
    macd_signal         INTEGER NOT NULL DEFAULT 9,
    risk_percent        REAL    NOT NULL DEFAULT 1.0,
    max_daily_drawdown  REAL    NOT NULL DEFAULT 5.0,
    max_positions       INTEGER NOT NULL DEFAULT 5,
    min_score           REAL    NOT NULL DEFAULT 60,
    session_start       TEXT    NOT NULL DEFAULT '08:00',
    session_end         TEXT    NOT NULL DEFAULT '20:00',
    breakeven_pips      REAL    NOT NULL DEFAULT 25,
    partial_close_pips  REAL    NOT NULL DEFAULT 40,
    trailing_pips       REAL    NOT NULL DEFAULT 30,
    trailing_step       REAL    NOT NULL DEFAULT 10
  );

  CREATE TABLE IF NOT EXISTS equity_curve (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    timestamp TEXT    NOT NULL,
    equity    REAL    NOT NULL,
    balance   REAL    NOT NULL
  );

  CREATE TABLE IF NOT EXISTS daily_pnl (
    date     TEXT    PRIMARY KEY,
    pnl      REAL    NOT NULL DEFAULT 0,
    trades   INTEGER NOT NULL DEFAULT 0,
    win_rate REAL    NOT NULL DEFAULT 0
  );
`);

export default db;
