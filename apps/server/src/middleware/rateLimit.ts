import type { NextFunction, Request, Response } from 'express';

interface RateLimitOptions {
  windowMs: number;
  max: number;
  message: string;
}

/**
 * Simple in-memory sliding-window rate limiter keyed by requester IP.
 */
export function createRateLimiter({
  windowMs,
  max,
  message,
}: RateLimitOptions) {
  const hits = new Map<string, number[]>();

  return (req: Request, res: Response, next: NextFunction): void => {
    // Prefer Cloudflare real client IP when behind Cloudflare Tunnel / Proxy
    const cfIp = req.header('cf-connecting-ip')?.trim();
    const key = cfIp || req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const cutoff = now - windowMs;
    const recent = (hits.get(key) ?? []).filter((ts) => ts > cutoff);

    if (recent.length >= max) {
      res.status(429).json({ error: message });
      return;
    }

    recent.push(now);
    hits.set(key, recent);

    if (hits.size > 500) {
      for (const [storedKey, timestamps] of hits) {
        if (timestamps.every((ts) => ts <= cutoff)) {
          hits.delete(storedKey);
        }
      }
    }

    next();
  };
}
