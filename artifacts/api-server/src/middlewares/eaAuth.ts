import type { Request, Response, NextFunction } from "express";

const EA_API_KEY = process.env["EA_API_KEY"] ?? "";

/**
 * Middleware for EA-only endpoints (data push, signal poll, ack).
 * Accepts the key via:
 *   1. X-Api-Key header
 *   2. Authorization: Bearer <key> header
 *   3. apiKey field in JSON body
 *   4. apiKey query parameter
 *
 * If EA_API_KEY is not configured, all requests pass through (open mode).
 */
export function requireEaApiKey(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (!EA_API_KEY) {
    next();
    return;
  }

  const fromHeader =
    req.headers["x-api-key"] ??
    (req.headers["authorization"] ?? "").toString().replace(/^Bearer\s+/i, "");
  const fromBody = (req.body as Record<string, unknown>)?.["apiKey"];
  const fromQuery = req.query["apiKey"];

  const provided = ((fromHeader || fromBody || fromQuery) ?? "")
    .toString()
    .trim();

  if (!provided) {
    res.status(401).json({ error: "API key required" });
    return;
  }

  if (provided !== EA_API_KEY) {
    res.status(403).json({ error: "Invalid API key" });
    return;
  }

  next();
}
