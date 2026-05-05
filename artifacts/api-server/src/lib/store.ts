import { randomUUID } from "crypto";
import db from "./db";

export interface Position {
  ticket: number;
  symbol: string;
  type: "BUY" | "SELL";
  lots: number;
  openPrice: number;
  currentPrice: number;
  stopLoss: number;
  takeProfit: number;
  profit: number;
  profitPips: number;
  openTime: string;
  comment?: string;
}

export interface ClosedTrade {
  ticket: number;
  symbol: string;
  type: "BUY" | "SELL";
  lots: number;
  openPrice: number;
  closePrice: number;
  profit: number;
  pips: number;
  openTime: string;
  closeTime: string;
  comment?: string;
}

export type SignalType =
  | "BUY"
  | "SELL"
  | "CLOSE_ALL"
  | "CLOSE_TICKET"
  | "START"
  | "STOP"
  | "UPDATE_CONFIG";

export type SignalStatus = "pending" | "acknowledged" | "failed";

export interface Signal {
  id: string;
  type: SignalType;
  symbol?: string | null;
  lots?: number | null;
  stopLoss?: number | null;
  takeProfit?: number | null;
  ticket?: number | null;
  status: SignalStatus;
  createdAt: string;
  note?: string | null;
}

export interface EaConfig {
  magicNumber: number;
  maFastPeriod: number;
  maSlowPeriod: number;
  rsiPeriod: number;
  rsiOversold: number;
  rsiOverbought: number;
  bbPeriod: number;
  bbDeviation: number;
  macdFast: number;
  macdSlow: number;
  macdSignal: number;
  riskPercent: number;
  maxDailyDrawdown: number;
  maxPositions: number;
  minScore: number;
  sessionStart: string;
  sessionEnd: string;
  breakevenPips: number;
  partialClosePips: number;
  trailingPips: number;
  trailingStep: number;
}

export interface EquityPoint {
  timestamp: string;
  equity: number;
  balance: number;
}

export interface DailyPnl {
  date: string;
  pnl: number;
  trades: number;
  winRate: number;
}

export interface EaLiveData {
  balance: number;
  equity: number;
  freeMargin: number;
  marginLevel: number;
  dailyPnl: number;
  totalTrades: number;
  winTrades: number;
  winRate: number;
  dynamicRisk: number;
  isRunning: boolean;
  symbol?: string;
  magic?: number;
  serverTime?: string;
  lastUpdated: number;
}

// ─── Prepared statements ─────────────────────────────────────────────────────

const stmts = {
  upsertLive: db.prepare(`
    INSERT INTO ea_live_data
      (id, balance, equity, free_margin, margin_level, daily_pnl,
       total_trades, win_trades, win_rate, dynamic_risk, is_running,
       symbol, magic, server_time, last_updated, starting_balance)
    VALUES (1,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET
      balance=excluded.balance, equity=excluded.equity,
      free_margin=excluded.free_margin, margin_level=excluded.margin_level,
      daily_pnl=excluded.daily_pnl, total_trades=excluded.total_trades,
      win_trades=excluded.win_trades, win_rate=excluded.win_rate,
      dynamic_risk=excluded.dynamic_risk, is_running=excluded.is_running,
      symbol=excluded.symbol, magic=excluded.magic,
      server_time=excluded.server_time, last_updated=excluded.last_updated,
      starting_balance=excluded.starting_balance
  `),

  deletePositions: db.prepare("DELETE FROM positions"),
  insertPosition: db.prepare(`
    INSERT OR REPLACE INTO positions
      (ticket,symbol,type,lots,open_price,current_price,
       stop_loss,take_profit,profit,profit_pips,open_time,comment)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
  `),

  insertHistory: db.prepare(`
    INSERT OR IGNORE INTO history
      (ticket,symbol,type,lots,open_price,close_price,profit,pips,open_time,close_time,comment)
    VALUES (?,?,?,?,?,?,?,?,?,?,?)
  `),
  countHistory: db.prepare("SELECT COUNT(*) as n FROM history"),
  deleteOldHistory: db.prepare(`
    DELETE FROM history WHERE ticket IN
      (SELECT ticket FROM history ORDER BY close_time ASC LIMIT ?)
  `),

  insertSignal: db.prepare(`
    INSERT INTO signals (id,type,symbol,lots,stop_loss,take_profit,ticket,status,created_at,note)
    VALUES (?,?,?,?,?,?,?,?,?,?)
  `),
  updateSignalStatus: db.prepare(
    "UPDATE signals SET status=? WHERE id=?",
  ),

  upsertConfig: db.prepare(`
    INSERT INTO ea_config
      (id,magic_number,ma_fast_period,ma_slow_period,rsi_period,rsi_oversold,
       rsi_overbought,bb_period,bb_deviation,macd_fast,macd_slow,macd_signal,
       risk_percent,max_daily_drawdown,max_positions,min_score,
       session_start,session_end,breakeven_pips,partial_close_pips,
       trailing_pips,trailing_step)
    VALUES (1,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET
      magic_number=excluded.magic_number,
      ma_fast_period=excluded.ma_fast_period, ma_slow_period=excluded.ma_slow_period,
      rsi_period=excluded.rsi_period, rsi_oversold=excluded.rsi_oversold,
      rsi_overbought=excluded.rsi_overbought, bb_period=excluded.bb_period,
      bb_deviation=excluded.bb_deviation, macd_fast=excluded.macd_fast,
      macd_slow=excluded.macd_slow, macd_signal=excluded.macd_signal,
      risk_percent=excluded.risk_percent, max_daily_drawdown=excluded.max_daily_drawdown,
      max_positions=excluded.max_positions, min_score=excluded.min_score,
      session_start=excluded.session_start, session_end=excluded.session_end,
      breakeven_pips=excluded.breakeven_pips, partial_close_pips=excluded.partial_close_pips,
      trailing_pips=excluded.trailing_pips, trailing_step=excluded.trailing_step
  `),

  insertEquity: db.prepare(
    "INSERT INTO equity_curve (timestamp,equity,balance) VALUES (?,?,?)",
  ),
  countEquity: db.prepare("SELECT COUNT(*) as n FROM equity_curve"),
  deleteOldEquity: db.prepare(`
    DELETE FROM equity_curve WHERE id IN
      (SELECT id FROM equity_curve ORDER BY id ASC LIMIT ?)
  `),

  upsertDailyPnl: db.prepare(`
    INSERT INTO daily_pnl (date,pnl,trades,win_rate)
    VALUES (?,?,?,?)
    ON CONFLICT(date) DO UPDATE SET
      pnl=excluded.pnl, trades=excluded.trades, win_rate=excluded.win_rate
  `),
};

// ─── Row → domain type helpers ────────────────────────────────────────────────

function rowToPosition(r: Record<string, unknown>): Position {
  return {
    ticket: r["ticket"] as number,
    symbol: r["symbol"] as string,
    type: r["type"] as "BUY" | "SELL",
    lots: r["lots"] as number,
    openPrice: r["open_price"] as number,
    currentPrice: r["current_price"] as number,
    stopLoss: r["stop_loss"] as number,
    takeProfit: r["take_profit"] as number,
    profit: r["profit"] as number,
    profitPips: r["profit_pips"] as number,
    openTime: r["open_time"] as string,
    comment: r["comment"] as string | undefined,
  };
}

function rowToTrade(r: Record<string, unknown>): ClosedTrade {
  return {
    ticket: r["ticket"] as number,
    symbol: r["symbol"] as string,
    type: r["type"] as "BUY" | "SELL",
    lots: r["lots"] as number,
    openPrice: r["open_price"] as number,
    closePrice: r["close_price"] as number,
    profit: r["profit"] as number,
    pips: r["pips"] as number,
    openTime: r["open_time"] as string,
    closeTime: r["close_time"] as string,
    comment: r["comment"] as string | undefined,
  };
}

function rowToSignal(r: Record<string, unknown>): Signal {
  return {
    id: r["id"] as string,
    type: r["type"] as SignalType,
    symbol: r["symbol"] as string | null,
    lots: r["lots"] as number | null,
    stopLoss: r["stop_loss"] as number | null,
    takeProfit: r["take_profit"] as number | null,
    ticket: r["ticket"] as number | null,
    status: r["status"] as SignalStatus,
    createdAt: r["created_at"] as string,
    note: r["note"] as string | null,
  };
}

// ─── Store ────────────────────────────────────────────────────────────────────

class Store {
  liveData: EaLiveData = {
    balance: 0, equity: 0, freeMargin: 0, marginLevel: 0,
    dailyPnl: 0, totalTrades: 0, winTrades: 0, winRate: 0,
    dynamicRisk: 1.0, isRunning: false, lastUpdated: 0,
  };

  positions: Position[] = [];
  history: ClosedTrade[] = [];
  signals: Signal[] = [];

  config: EaConfig = {
    magicNumber: 202501, maFastPeriod: 10, maSlowPeriod: 50,
    rsiPeriod: 14, rsiOversold: 30, rsiOverbought: 70,
    bbPeriod: 20, bbDeviation: 2.0, macdFast: 12, macdSlow: 26, macdSignal: 9,
    riskPercent: 1.0, maxDailyDrawdown: 5.0, maxPositions: 5, minScore: 60,
    sessionStart: "08:00", sessionEnd: "20:00",
    breakevenPips: 25, partialClosePips: 40, trailingPips: 30, trailingStep: 10,
  };

  equityCurve: EquityPoint[] = [];
  dailyPnlHistory: DailyPnl[] = [];

  private startingBalance = 0;
  private todayDate = "";
  private todayWins = 0;
  private todayTrades = 0;

  constructor() {
    this._loadFromDb();
  }

  private _loadFromDb() {
    // Live data
    const live = db
      .prepare("SELECT * FROM ea_live_data WHERE id=1")
      .get() as Record<string, unknown> | undefined;
    if (live) {
      this.liveData = {
        balance: live["balance"] as number,
        equity: live["equity"] as number,
        freeMargin: live["free_margin"] as number,
        marginLevel: live["margin_level"] as number,
        dailyPnl: live["daily_pnl"] as number,
        totalTrades: live["total_trades"] as number,
        winTrades: live["win_trades"] as number,
        winRate: live["win_rate"] as number,
        dynamicRisk: live["dynamic_risk"] as number,
        isRunning: (live["is_running"] as number) === 1,
        symbol: live["symbol"] as string | undefined,
        magic: live["magic"] as number | undefined,
        serverTime: live["server_time"] as string | undefined,
        lastUpdated: live["last_updated"] as number,
      };
      this.startingBalance = live["starting_balance"] as number;
    }

    // Positions
    this.positions = (
      db.prepare("SELECT * FROM positions").all() as Record<string, unknown>[]
    ).map(rowToPosition);

    // History (newest first)
    this.history = (
      db
        .prepare("SELECT * FROM history ORDER BY close_time DESC LIMIT 200")
        .all() as Record<string, unknown>[]
    ).map(rowToTrade);

    // Signals (all, newest last)
    this.signals = (
      db
        .prepare("SELECT * FROM signals ORDER BY created_at ASC")
        .all() as Record<string, unknown>[]
    ).map(rowToSignal);

    // Config
    const cfg = db
      .prepare("SELECT * FROM ea_config WHERE id=1")
      .get() as Record<string, unknown> | undefined;
    if (cfg) {
      this.config = {
        magicNumber: cfg["magic_number"] as number,
        maFastPeriod: cfg["ma_fast_period"] as number,
        maSlowPeriod: cfg["ma_slow_period"] as number,
        rsiPeriod: cfg["rsi_period"] as number,
        rsiOversold: cfg["rsi_oversold"] as number,
        rsiOverbought: cfg["rsi_overbought"] as number,
        bbPeriod: cfg["bb_period"] as number,
        bbDeviation: cfg["bb_deviation"] as number,
        macdFast: cfg["macd_fast"] as number,
        macdSlow: cfg["macd_slow"] as number,
        macdSignal: cfg["macd_signal"] as number,
        riskPercent: cfg["risk_percent"] as number,
        maxDailyDrawdown: cfg["max_daily_drawdown"] as number,
        maxPositions: cfg["max_positions"] as number,
        minScore: cfg["min_score"] as number,
        sessionStart: cfg["session_start"] as string,
        sessionEnd: cfg["session_end"] as string,
        breakevenPips: cfg["breakeven_pips"] as number,
        partialClosePips: cfg["partial_close_pips"] as number,
        trailingPips: cfg["trailing_pips"] as number,
        trailingStep: cfg["trailing_step"] as number,
      };
    }

    // Equity curve (last 500)
    this.equityCurve = (
      db
        .prepare(
          "SELECT timestamp,equity,balance FROM equity_curve ORDER BY id ASC",
        )
        .all() as Record<string, unknown>[]
    ).map((r) => ({
      timestamp: r["timestamp"] as string,
      equity: r["equity"] as number,
      balance: r["balance"] as number,
    }));

    // Daily PnL (last 90 days)
    this.dailyPnlHistory = (
      db
        .prepare(
          "SELECT date,pnl,trades,win_rate FROM daily_pnl ORDER BY date DESC LIMIT 90",
        )
        .all() as Record<string, unknown>[]
    ).map((r) => ({
      date: r["date"] as string,
      pnl: r["pnl"] as number,
      trades: r["trades"] as number,
      winRate: r["win_rate"] as number,
    }));

    // Restore today's counters
    const today = new Date().toISOString().substring(0, 10);
    this.todayDate = today;
    const todayRow = this.dailyPnlHistory.find((d) => d.date === today);
    if (todayRow) {
      this.todayTrades = todayRow.trades;
      this.todayWins = Math.round(todayRow.trades * todayRow.winRate);
    }
  }

  // ─── Public API ─────────────────────────────────────────────────────────────

  addSignal(type: SignalType, opts: Partial<Signal> = {}): Signal {
    const signal: Signal = {
      id: randomUUID(),
      type,
      status: "pending",
      createdAt: new Date().toISOString(),
      ...opts,
    };
    this.signals.push(signal);
    stmts.insertSignal.run(
      signal.id, signal.type, signal.symbol ?? null,
      signal.lots ?? null, signal.stopLoss ?? null,
      signal.takeProfit ?? null, signal.ticket ?? null,
      signal.status, signal.createdAt, signal.note ?? null,
    );
    return signal;
  }

  ackSignal(id: string, status: SignalStatus): boolean {
    const s = this.signals.find((x) => x.id === id);
    if (!s) return false;
    s.status = status;
    stmts.updateSignalStatus.run(status, id);
    return true;
  }

  getPendingSignals(): Signal[] {
    return this.signals.filter((s) => s.status === "pending");
  }

  updateLiveData(data: Partial<EaLiveData>, positions: Position[]) {
    const now = Date.now();
    Object.assign(this.liveData, data);
    this.liveData.lastUpdated = now;
    this.positions = positions;

    if (this.startingBalance === 0 && data.balance && data.balance > 0) {
      this.startingBalance = data.balance;
    }

    const equityPoint: EquityPoint = {
      timestamp: new Date().toISOString(),
      equity: this.liveData.equity,
      balance: this.liveData.balance,
    };
    this.equityCurve.push(equityPoint);

    const today = new Date().toISOString().substring(0, 10);
    if (today !== this.todayDate) {
      this.todayDate = today;
      this.todayWins = 0;
      this.todayTrades = 0;
    }

    // ── Persist ────────────────────────────────────────────────────────────
    const persistAll = db.transaction(() => {
      stmts.upsertLive.run(
        this.liveData.balance, this.liveData.equity,
        this.liveData.freeMargin, this.liveData.marginLevel,
        this.liveData.dailyPnl, this.liveData.totalTrades,
        this.liveData.winTrades, this.liveData.winRate,
        this.liveData.dynamicRisk, this.liveData.isRunning ? 1 : 0,
        this.liveData.symbol ?? null, this.liveData.magic ?? null,
        this.liveData.serverTime ?? null, now, this.startingBalance,
      );

      stmts.deletePositions.run();
      for (const p of positions) {
        stmts.insertPosition.run(
          p.ticket, p.symbol, p.type, p.lots,
          p.openPrice, p.currentPrice, p.stopLoss, p.takeProfit,
          p.profit, p.profitPips, p.openTime, p.comment ?? null,
        );
      }

      stmts.insertEquity.run(
        equityPoint.timestamp, equityPoint.equity, equityPoint.balance,
      );
      const { n: equityCount } = stmts.countEquity.get() as { n: number };
      if (equityCount > 500) {
        stmts.deleteOldEquity.run(equityCount - 500);
        this.equityCurve = this.equityCurve.slice(-500);
      }
    });

    persistAll();
  }

  addClosedTrade(trade: ClosedTrade) {
    this.history.unshift(trade);

    const today = new Date().toISOString().substring(0, 10);
    this.todayTrades++;
    if (trade.profit > 0) this.todayWins++;

    const existing = this.dailyPnlHistory.find((d) => d.date === today);
    const winRate =
      this.todayTrades > 0 ? this.todayWins / this.todayTrades : 0;
    if (existing) {
      existing.pnl += trade.profit;
      existing.trades++;
      existing.winRate = winRate;
    } else {
      this.dailyPnlHistory.unshift({
        date: today,
        pnl: trade.profit,
        trades: 1,
        winRate: trade.profit > 0 ? 1 : 0,
      });
    }

    const persistTrade = db.transaction(() => {
      stmts.insertHistory.run(
        trade.ticket, trade.symbol, trade.type, trade.lots,
        trade.openPrice, trade.closePrice, trade.profit, trade.pips,
        trade.openTime, trade.closeTime, trade.comment ?? null,
      );
      const { n: histCount } = stmts.countHistory.get() as { n: number };
      if (histCount > 200) {
        stmts.deleteOldHistory.run(histCount - 200);
        this.history = this.history.slice(0, 200);
      }

      const updatedRow = this.dailyPnlHistory.find((d) => d.date === today)!;
      stmts.upsertDailyPnl.run(
        updatedRow.date, updatedRow.pnl, updatedRow.trades, updatedRow.winRate,
      );
    });

    persistTrade();
  }

  saveConfig() {
    stmts.upsertConfig.run(
      this.config.magicNumber, this.config.maFastPeriod, this.config.maSlowPeriod,
      this.config.rsiPeriod, this.config.rsiOversold, this.config.rsiOverbought,
      this.config.bbPeriod, this.config.bbDeviation,
      this.config.macdFast, this.config.macdSlow, this.config.macdSignal,
      this.config.riskPercent, this.config.maxDailyDrawdown,
      this.config.maxPositions, this.config.minScore,
      this.config.sessionStart, this.config.sessionEnd,
      this.config.breakevenPips, this.config.partialClosePips,
      this.config.trailingPips, this.config.trailingStep,
    );
  }

  getStatsSummary() {
    const isOnline = Date.now() - this.liveData.lastUpdated < 30_000;
    const drawdown =
      this.startingBalance > 0
        ? Math.max(
            0,
            ((this.startingBalance - this.liveData.equity) /
              this.startingBalance) *
              100,
          )
        : 0;
    const totalPnl = this.liveData.balance - this.startingBalance;

    return {
      balance: this.liveData.balance,
      equity: this.liveData.equity,
      freeMargin: this.liveData.freeMargin,
      dailyPnl: this.liveData.dailyPnl,
      dailyPnlPct:
        this.startingBalance > 0
          ? (this.liveData.dailyPnl / this.startingBalance) * 100
          : 0,
      totalPnl,
      drawdown: this.liveData.equity - this.liveData.balance,
      drawdownPct: drawdown,
      winRate: this.liveData.winRate,
      totalTrades: this.liveData.totalTrades,
      winTrades: this.liveData.winTrades,
      openPositions: this.positions.length,
      dynamicRisk: this.liveData.dynamicRisk,
      isRunning: this.liveData.isRunning,
      online: isOnline,
    };
  }
}

export const store = new Store();
