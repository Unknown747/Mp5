import { Router } from "express";

const router = Router();

/**
 * Returns the EA API key so the dashboard Config page can display it.
 * No auth needed here — this is the admin panel endpoint.
 */
router.get("/admin/api-key", (_req, res) => {
  const key = process.env["EA_API_KEY"] ?? "";
  res.json({ apiKey: key, configured: key.length > 0 });
});

export default router;
