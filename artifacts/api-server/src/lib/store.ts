import { randomUUID } from "crypto";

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

class Store {
  liveData: EaLiveData = {
    balance: 0,
    equity: 0,
    freeMargin: 0,
    marginLevel: 0,
    dailyPnl: 0,
    totalTrades: 0,
    winTrades: 0,
    winRate: 0.5,
    dynamicRisk: 1.0,
    isRunning: false,
    lastUpdated: 0,
  };

  positions: Position[] = [];
  history: ClosedTrade[] = [];
  signals: Signal[] = [];

  config: EaConfig = {
    magicNumber: 202501,
    maFastPeriod: 10,
    maSlowPeriod: 50,
    rsiPeriod: 14,
    rsiOversold: 30,
    rsiOverbought: 70,
    bbPeriod: 20,
    bbDeviation: 2.0,
    macdFast: 12,
    macdSlow: 26,
    macdSignal: 9,
    riskPercent: 1.0,
    maxDailyDrawdown: 5.0,
    maxPositions: 5,
    minScore: 60,
    sessionStart: "08:00",
    sessionEnd: "20:00",
    breakevenPips: 25,
    partialClosePips: 40,
    trailingPips: 30,
    trailingStep: 10,
  };

  equityCurve: EquityPoint[] = [];
  dailyPnlHistory: DailyPnl[] = [];

  private startingBalance = 0;
  private todayDate = "";
  private todayWins = 0;
  private todayTrades = 0;

  addSignal(type: SignalType, opts: Partial<Signal> = {}): Signal {
    const signal: Signal = {
      id: randomUUID(),
      type,
      status: "pending",
      createdAt: new Date().toISOString(),
      ...opts,
    };
    this.signals.push(signal);
    return signal;
  }

  ackSignal(id: string, status: SignalStatus): boolean {
    const s = this.signals.find((x) => x.id === id);
    if (!s) return false;
    s.status = status;
    return true;
  }

  getPendingSignals(): Signal[] {
    return this.signals.filter((s) => s.status === "pending");
  }

  updateLiveData(data: Partial<EaLiveData>, positions: Position[]) {
    const now = Date.now();
    const prevBalance = this.liveData.balance;

    Object.assign(this.liveData, data);
    this.liveData.lastUpdated = now;
    this.positions = positions;

    if (this.startingBalance === 0 && data.balance && data.balance > 0) {
      this.startingBalance = data.balance;
    }

    // Equity curve — record every update (max 500 points)
    this.equityCurve.push({
      timestamp: new Date().toISOString(),
      equity: this.liveData.equity,
      balance: this.liveData.balance,
    });
    if (this.equityCurve.length > 500) {
      this.equityCurve.shift();
    }

    // Daily PnL aggregation
    const today = new Date().toISOString().substring(0, 10);
    if (today !== this.todayDate) {
      this.todayDate = today;
      this.todayWins = 0;
      this.todayTrades = 0;
    }
  }

  addClosedTrade(trade: ClosedTrade) {
    this.history.unshift(trade);
    if (this.history.length > 200) {
      this.history.pop();
    }

    const today = new Date().toISOString().substring(0, 10);
    this.todayTrades++;
    if (trade.profit > 0) this.todayWins++;

    const existing = this.dailyPnlHistory.find((d) => d.date === today);
    if (existing) {
      existing.pnl += trade.profit;
      existing.trades++;
      existing.winRate = this.todayWins / this.todayTrades;
    } else {
      this.dailyPnlHistory.unshift({
        date: today,
        pnl: trade.profit,
        trades: 1,
        winRate: trade.profit > 0 ? 1 : 0,
      });
      if (this.dailyPnlHistory.length > 90) {
        this.dailyPnlHistory.pop();
      }
    }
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
