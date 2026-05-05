import { Router } from "express";
import { store } from "../lib/store";
import { requireEaApiKey } from "../middlewares/eaAuth";
import type { SignalType, SignalStatus } from "../lib/store";

// requireEaApiKey is used on POST /signals/:id/ack only

const router = Router();

// EA polls pending signals — no key required (read-only, EA ack is the sensitive action)
router.get("/signals", (_req, res) => {
  res.json(store.getPendingSignals());
});

router.post("/signals", (req, res) => {
  const body = req.body;
  if (!body.type) {
    res.status(400).json({ error: "type is required" });
    return;
  }

  const signal = store.addSignal(body.type as SignalType, {
    symbol: body.symbol ?? null,
    lots: body.lots ?? null,
    stopLoss: body.stopLoss ?? null,
    takeProfit: body.takeProfit ?? null,
    ticket: body.ticket ?? null,
    note: body.note ?? null,
  });

  res.status(201).json(signal);
});

// EA acks — requires API key
router.post("/signals/:id/ack", requireEaApiKey, (req, res) => {
  const { id } = req.params;
  const { status } = req.body as { status: SignalStatus; message?: string };

  if (!status) {
    res.status(400).json({ error: "status is required" });
    return;
  }

  const ok = store.ackSignal(id, status);
  if (!ok) {
    res.status(404).json({ error: "signal not found" });
    return;
  }

  res.json({ ok: true, message: `signal ${id} marked as ${status}` });
});

export default router;
