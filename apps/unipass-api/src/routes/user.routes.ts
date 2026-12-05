import { Router, Request, Response, NextFunction } from 'express';
import { eq, desc } from 'drizzle-orm';
import { z } from 'zod';
import crypto from 'crypto';
import { db } from '../infrastructure/database/client';
import { users, auditLogs } from '../infrastructure/database/schema';
import { hashPassword, verifyPassword } from '../infrastructure/crypto/hashing';
import { encrypt } from '../infrastructure/crypto/encryption';
import { requireAuth } from '../middleware/auth.middleware';
import { AppError } from '../shared/errors/app-error';

const router = Router();
router.use(requireAuth);

router.patch('/profile', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const body = z
      .object({
        firstName: z.string().min(1).max(100).optional(),
        lastName: z.string().min(1).max(100).optional(),
      })
      .parse(req.body);

    const [updated] = await db
      .update(users)
      .set({ ...body, updatedAt: new Date() })
      .where(eq(users.id, req.user!.id))
      .returning({
        id: users.id,
        email: users.email,
        firstName: users.firstName,
        lastName: users.lastName,
        role: users.role,
        mfaEnabled: users.mfaEnabled,
      });

    res.json({ user: updated });
  } catch (err) {
    next(err);
  }
});

router.post('/password', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const body = z
      .object({
        currentPassword: z.string().optional(),
        newPassword: z.string().min(8),
      })
      .parse(req.body);

    const [user] = await db.select().from(users).where(eq(users.id, req.user!.id)).limit(1);
    if (user.passwordHash) {
      if (!body.currentPassword || !(await verifyPassword(body.currentPassword, user.passwordHash))) {
        throw new AppError('Current password is incorrect', 400, 'INVALID_PASSWORD');
      }
    }

    await db
      .update(users)
      .set({ passwordHash: await hashPassword(body.newPassword), updatedAt: new Date() })
      .where(eq(users.id, req.user!.id));

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post('/mfa/setup', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
    const bytes = crypto.randomBytes(20);
    let secret = '';
    for (const b of bytes) {
      secret += alphabet[b % 32];
    }

    await db
      .update(users)
      .set({ mfaSecret: encrypt(secret), mfaEnabled: true, updatedAt: new Date() })
      .where(eq(users.id, req.user!.id));

    const otpauthUrl = `otpauth://totp/UniPass:${encodeURIComponent(req.user!.email)}?secret=${secret}&issuer=UniPass`;
    res.json({ secret, otpauthUrl });
  } catch (err) {
    next(err);
  }
});

router.post('/mfa/disable', async (req: Request, res: Response, next: NextFunction) => {
  try {
    await db
      .update(users)
      .set({ mfaEnabled: false, mfaSecret: null, updatedAt: new Date() })
      .where(eq(users.id, req.user!.id));
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.get('/audit-logs', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const logs = await db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.userId, req.user!.id))
      .orderBy(desc(auditLogs.createdAt))
      .limit(50);
    res.json({ logs });
  } catch (err) {
    next(err);
  }
});

export default router;
