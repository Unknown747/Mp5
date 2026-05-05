import { Router } from "express";
import { store } from "../lib/store";
import type { SignalType, SignalStatus } from "../lib/store";

const router = Router();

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

router.post("/signals/:id/ack", (req, res) => {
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
