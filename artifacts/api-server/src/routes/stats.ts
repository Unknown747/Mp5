import { Router } from "express";
import { store } from "../lib/store";

const router = Router();

router.get("/stats/summary", (_req, res) => {
  res.json(store.getStatsSummary());
});

router.get("/stats/equity-curve", (req, res) => {
  const limit = Math.min(Number(req.query["limit"]) || 200, 500);
  const data = store.equityCurve.slice(-limit);
  res.json(data);
});

router.get("/stats/daily-pnl", (_req, res) => {
  res.json(store.dailyPnlHistory);
});

export default router;
