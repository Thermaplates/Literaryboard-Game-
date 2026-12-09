import type { NextFunction, Request, Response } from 'express';

/**
 * Lightweight HTTP request logger middleware for VPS / Docker logs.
 * Skips noisy static asset/health requests so `docker compose logs -f` stays readable.
 */
export function requestLogger(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (
    req.path === '/api/health' ||
    req.path.startsWith('/assets/') ||
    req.path.startsWith('/uploads/')
  ) {
    next();
    return;
  }

  const start = Date.now();
  res.on('finish', () => {
    const durationMs = Date.now() - start;
    const cfIp = req.header('cf-connecting-ip');
    const ip = (cfIp && cfIp.trim()) || req.ip || req.socket.remoteAddress || '-';
    console.log(
      `[HTTP] ${req.method} ${req.originalUrl} -> ${res.statusCode} (${durationMs}ms) ip=${ip}`
    );
  });

  next();
}
