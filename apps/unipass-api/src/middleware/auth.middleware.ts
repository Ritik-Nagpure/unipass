import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { eq, and, isNull, gt } from 'drizzle-orm';
import { db } from '../infrastructure/database/client';
import { sessions, users } from '../infrastructure/database/schema';
import { env } from '../config/env';
import { AppError } from '../shared/errors/app-error';

export const SESSION_COOKIE_NAME = 'unipass_session';

interface SessionJwtPayload {
  sub: string;
  sid: string;
  role: string;
  email: string;
}

export async function optionalAuth(
  req: Request,
  _res: Response,
  next: NextFunction
) {
  try {
    const rawToken =
      req.cookies?.[SESSION_COOKIE_NAME] ||
      (req.headers.authorization?.startsWith('Bearer ')
        ? req.headers.authorization.slice(7)
        : undefined);

    if (!rawToken) {
      return next();
    }

    const decoded = jwt.verify(rawToken, env.JWT_SECRET) as SessionJwtPayload;
    if (!decoded?.sid || !decoded?.sub) {
      return next();
    }

    const now = new Date();
    const rows = await db
      .select({
        sessionId: sessions.id,
        userId: users.id,
        email: users.email,
        role: users.role,
        firstName: users.firstName,
        lastName: users.lastName,
        mfaEnabled: users.mfaEnabled,
        status: users.status,
      })
      .from(sessions)
      .innerJoin(users, eq(sessions.userId, users.id))
      .where(
        and(
          eq(sessions.id, decoded.sid),
          eq(sessions.userId, decoded.sub),
          isNull(sessions.revokedAt),
          gt(sessions.expiresAt, now)
        )
      )
      .limit(1);

    if (rows.length > 0 && rows[0].status === 'active') {
      const row = rows[0];
      req.user = {
        id: row.userId,
        email: row.email,
        role: row.role,
        firstName: row.firstName,
        lastName: row.lastName,
        mfaEnabled: row.mfaEnabled,
      };
      req.sessionId = row.sessionId;
    }
  } catch {
    // Ignore invalid or expired JWT in optionalAuth
  }
  next();
}

export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  if (!req.user) {
    return next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
  }
  next();
}

export function requireAdmin(req: Request, _res: Response, next: NextFunction) {
  if (!req.user) {
    return next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
  }
  if (req.user.role !== 'admin') {
    return next(new AppError('Admin access required', 403, 'FORBIDDEN'));
  }
  next();
}
