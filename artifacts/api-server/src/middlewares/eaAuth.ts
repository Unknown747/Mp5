import type { Request, Response, NextFunction } from "express";
import { randomUUID } from "crypto";

let runtimeKey: string = process.env["EA_API_KEY"] ?? "";

export function getActiveKey(): string {
  return runtimeKey;
}

export function regenerateKey(): string {
  runtimeKey = randomUUID().replace(/-/g, "");
  return runtimeKey;
}

/**
 * Middleware for EA-only endpoints (data push and signal ack).
 * Accepts the key via:
 *   1. X-Api-Key header
 *   2. Authorization: Bearer <key> header
 *   3. apiKey field in JSON body
 *   4. apiKey query parameter
 *
 * If no key is configured (env + runtime both empty), all requests pass through.
 */
export function requireEaApiKey(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (!runtimeKey) {
    next();
    return;
  }

  const fromHeader =
    (req.headers["x-api-key"] as string | undefined) ??
    (req.headers["authorization"] ?? "").toString().replace(/^Bearer\s+/i, "");
  const fromBody = (req.body as Record<string, unknown>)?.["apiKey"];
  const fromQuery = req.query["apiKey"];

  const provided = String(fromHeader || fromBody || fromQuery || "").trim();

  if (!provided) {
    res.status(401).json({ error: "API key required" });
    return;
  }

  if (provided !== runtimeKey) {
    res.status(403).json({ error: "Invalid API key" });
    return;
  }

  next();
}
