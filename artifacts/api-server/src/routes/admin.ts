import { Router } from "express";
import { getActiveKey, regenerateKey } from "../middlewares/eaAuth";

const router = Router();

/**
 * Returns the current EA API key for display in the dashboard Config page.
 * No additional auth — dashboard admin access is assumed.
 */
router.get("/admin/api-key", (_req, res) => {
  const key = getActiveKey();
  res.json({ apiKey: key, configured: key.length > 0 });
});

/**
 * Generates a new random API key in memory.
 * NOTE: This key is reset to EA_API_KEY env var on server restart.
 * To persist permanently, update the EA_API_KEY environment variable.
 */
router.post("/admin/api-key/regenerate", (_req, res) => {
  const newKey = regenerateKey();
  res.json({
    apiKey: newKey,
    configured: true,
    warning:
      "Key is active in memory. Update EA_API_KEY env var to persist across restarts.",
  });
});

export default router;
