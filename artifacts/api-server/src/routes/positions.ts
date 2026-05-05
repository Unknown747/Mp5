import { Router } from "express";
import { store } from "../lib/store";

const router = Router();

router.get("/positions", (_req, res) => {
  res.json(store.positions);
});

export default router;
