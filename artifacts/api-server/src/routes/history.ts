import { Router } from "express";
import { store } from "../lib/store";
import { requireEaApiKey } from "../middlewares/eaAuth";
import type { ClosedTrade } from "../lib/store";

const router = Router();

router.get("/history", (req, res) => {
  const limit = Math.min(Number(req.query["limit"]) || 50, 200);
  const offset = Number(req.query["offset"]) || 0;
  const slice = store.history.slice(offset, offset + limit);
  res.json(slice);
});

// EA pushes a closed trade (called after order closes on MT5)
router.post("/ea/history", requireEaApiKey, (req, res) => {
  const body = req.body as Partial<ClosedTrade>;

  if (!body.ticket || !body.symbol || !body.type) {
    res.status(400).json({ error: "ticket, symbol, and type are required" });
    return;
  }

  const trade: ClosedTrade = {
    ticket:     Number(body.ticket),
    symbol:     String(body.symbol),
    type:       body.type as "BUY" | "SELL",
    lots:       Number(body.lots ?? 0.01),
    openPrice:  Number(body.openPrice ?? 0),
    closePrice: Number(body.closePrice ?? 0),
    profit:     Number(body.profit ?? 0),
    pips:       Number(body.pips ?? 0),
    openTime:   String(body.openTime ?? new Date().toISOString()),
    closeTime:  String(body.closeTime ?? new Date().toISOString()),
    comment:    body.comment,
  };

  store.addClosedTrade(trade);
  res.status(201).json({ ok: true, ticket: trade.ticket });
});

export default router;
