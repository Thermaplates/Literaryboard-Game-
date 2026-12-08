import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';

const LOCAL_IPS = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

function safePinEqual(provided: string, expected: string): boolean {
  const bufA = Buffer.from(provided, 'utf-8');
  const bufB = Buffer.from(expected, 'utf-8');
  if (bufA.length !== bufB.length) {
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

export function isLocalRequest(req: Request): boolean {
  if (
    req.headers['x-forwarded-for'] ||
    req.headers['cf-connecting-ip'] ||
    req.headers['x-real-ip']
  ) {
    return false;
  }
  const remote = req.socket.remoteAddress ?? '';
  return LOCAL_IPS.has(remote);
}

export function localhostGuard(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (!env.ADMIN_LOCALHOST_ONLY) {
    next();
    return;
  }
  if (!isLocalRequest(req)) {
    res.status(403).json({
      error:
        'Akses Creator Studio (/admin) diblokir dari luar localhost (ADMIN_LOCALHOST_ONLY=true).',
    });
    return;
  }
  next();
}

export function pinGuard(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const pin = (req.header('x-admin-pin') ?? '').trim();
  if (!safePinEqual(pin, env.ADMIN_PIN)) {
    res.status(401).json({ error: 'PIN Admin tidak valid.' });
    return;
  }
  next();
}
