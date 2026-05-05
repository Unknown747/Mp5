import { Router } from "express";
import { store } from "../lib/store";
import { requireEaApiKey } from "../middlewares/eaAuth";
import type { Position } from "../lib/store";

const router = Router();

router.post("/ea/data", requireEaApiKey, (req, res) => {
  const body = req.body;
  const positions: Position[] = (body.positions ?? []).map((p: Position) => ({
    ticket: p.ticket,
    symbol: p.symbol,
    type: p.type,
    lots: p.lots,
    openPrice: p.openPrice,
    currentPrice: p.currentPrice,
    stopLoss: p.stopLoss ?? 0,
    takeProfit: p.takeProfit ?? 0,
    profit: p.profit,
    profitPips: p.profitPips ?? 0,
    openTime: p.openTime,
    comment: p.comment,
  }));

  store.updateLiveData(
    {
      balance: body.balance ?? 0,
      equity: body.equity ?? 0,
      freeMargin: body.freeMargin ?? 0,
      marginLevel: body.marginLevel ?? 0,
      dailyPnl: body.dailyPnl ?? 0,
      totalTrades: body.totalTrades ?? 0,
      winTrades: body.winTrades ?? 0,
      winRate: body.winRate ?? 0,
      dynamicRisk: body.dynamicRisk ?? 0,
      isRunning: body.isRunning ?? false,
      symbol: body.symbol,
      magic: body.magic,
      serverTime: body.serverTime,
    },
    positions,
  );

  res.json({ ok: true, message: "data accepted" });
});

router.get("/ea/status", (_req, res) => {
  const isOnline = Date.now() - store.liveData.lastUpdated < 30_000;
  const secsSince =
    store.liveData.lastUpdated > 0
      ? Math.floor((Date.now() - store.liveData.lastUpdated) / 1000)
      : null;

  res.json({
    online: isOnline,
    isRunning: store.liveData.isRunning,
    lastHeartbeat:
      store.liveData.lastUpdated > 0
        ? new Date(store.liveData.lastUpdated).toISOString()
        : null,
    secondsSinceLastUpdate: secsSince,
    symbol: store.liveData.symbol ?? null,
    magic: store.liveData.magic ?? null,
  });
});

export default router;
