import { Router } from "express";
import { store } from "../lib/store";

const router = Router();

router.get("/history", (req, res) => {
  const limit = Math.min(Number(req.query["limit"]) || 50, 200);
  const offset = Number(req.query["offset"]) || 0;
  const slice = store.history.slice(offset, offset + limit);
  res.json(slice);
});

export default router;
