import { Request, Response, NextFunction } from 'express';
import { AppError } from '../shared/errors/app-error';

const hits = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(maxRequests = 60, windowMs = 60_000) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const key = `${req.ip || 'unknown'}:${req.baseUrl}`;
    const now = Date.now();
    const entry = hits.get(key);

    if (!entry || entry.resetAt <= now) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }

    if (entry.count >= maxRequests) {
      return next(new AppError('Too many requests', 429, 'RATE_LIMITED'));
    }

    entry.count += 1;
    next();
  };
}
