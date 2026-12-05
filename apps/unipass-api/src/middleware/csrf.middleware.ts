import { Request, Response, NextFunction } from 'express';
import { AppError } from '../shared/errors/app-error';
import { env } from '../config/env';

export function csrfProtection(req: Request, _res: Response, next: NextFunction) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    return next();
  }
  // OAuth2 token/revocation endpoints are called by 3rd-party backends
  if (req.path.startsWith('/oauth/token') || req.path.startsWith('/oauth/revoke')) {
    return next();
  }

  const origin = req.headers.origin;
  const referer = req.headers.referer;
  if (origin && env.NODE_ENV === 'production' && !origin.startsWith(env.APP_URL)) {
    return next(new AppError('Invalid request origin', 403, 'CSRF_FORBIDDEN'));
  }
  if (!origin && referer && env.NODE_ENV === 'production' && !referer.startsWith(env.APP_URL)) {
    return next(new AppError('Invalid request referer', 403, 'CSRF_FORBIDDEN'));
  }

  next();
}
