import { Router } from "express";
import { store } from "../lib/store";

const router = Router();

router.get("/config", (_req, res) => {
  res.json(store.config);
});

router.post("/config", (req, res) => {
  const body = req.body;
  Object.assign(store.config, body);
  res.json(store.config);
});

export default router;
