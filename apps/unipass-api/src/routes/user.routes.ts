import { Router, Request, Response, NextFunction } from 'express';
import { eq, desc } from 'drizzle-orm';
import { z } from 'zod';
import crypto from 'crypto';
import { db } from '../infrastructure/database/client';
import { users, auditLogs, sessions, authPolicies } from '../infrastructure/database/schema';
import { hashPassword, verifyPassword } from '../infrastructure/crypto/hashing';
import { decrypt, encrypt } from '../infrastructure/crypto/encryption';
import { requireAuth } from '../middleware/auth.middleware';
import { AppError } from '../shared/errors/app-error';
import { recordAuditLog } from '../modules/audit/application/audit.service';

const router = Router();
router.use(requireAuth);

function verifyTotp(secretBase32: string, code: string): boolean {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const clean = secretBase32.replace(/=+$/, '').toUpperCase();
  let bits = '';
  for (const ch of clean) {
    const value = alphabet.indexOf(ch);
    if (value === -1) continue;
    bits += value.toString(2).padStart(5, '0');
  }
  const key = Buffer.from(
    Array.from({ length: Math.floor(bits.length / 8) }, (_, index) =>
      parseInt(bits.slice(index * 8, index * 8 + 8), 2)
    )
  );
  const counter = Math.floor(Date.now() / 1000 / 30);
  for (let offset = -1; offset <= 1; offset++) {
    const counterBuffer = Buffer.alloc(8);
    counterBuffer.writeBigInt64BE(BigInt(counter + offset));
    const digest = crypto.createHmac('sha1', key).update(counterBuffer).digest();
    const offsetByte = digest[digest.length - 1] & 0xf;
    const binary =
      ((digest[offsetByte] & 0x7f) << 24) |
      ((digest[offsetByte + 1] & 0xff) << 16) |
      ((digest[offsetByte + 2] & 0xff) << 8) |
      (digest[offsetByte + 3] & 0xff);
    if ((binary % 1_000_000).toString().padStart(6, '0') === code.trim()) return true;
  }
  return false;
}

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
    if (!user) {
      throw new AppError('User not found', 404, 'NOT_FOUND');
    }
    const [policy] = await db.select().from(authPolicies).limit(1);
    const minLength = policy?.minPasswordLength ?? 8;
    if (body.newPassword.length < minLength) {
      throw new AppError(`Password must be at least ${minLength} characters`, 400, 'WEAK_PASSWORD');
    }
    if (user.passwordHash) {
      if (!body.currentPassword || !(await verifyPassword(body.currentPassword, user.passwordHash))) {
        throw new AppError('Current password is incorrect', 400, 'INVALID_PASSWORD');
      }
    }

    await db
      .update(users)
      .set({ passwordHash: await hashPassword(body.newPassword), updatedAt: new Date() })
      .where(eq(users.id, req.user!.id));
    await db
      .update(sessions)
      .set({ revokedAt: new Date() })
      .where(eq(sessions.userId, req.user!.id));
    await recordAuditLog({
      userId: req.user!.id,
      action: 'user.password.changed',
      resourceType: 'user',
      resourceId: req.user!.id,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.clearCookie('unipass_session', { path: '/' });
    res.json({ ok: true, sessionsRevoked: true });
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
      .set({ mfaSecret: encrypt(secret), mfaEnabled: false, updatedAt: new Date() })
      .where(eq(users.id, req.user!.id));

    const otpauthUrl = `otpauth://totp/UniPass:${encodeURIComponent(req.user!.email)}?secret=${secret}&issuer=UniPass`;
    res.json({ secret, otpauthUrl });
  } catch (err) {
    next(err);
  }
});

router.post('/mfa/verify', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const body = z.object({ code: z.string().regex(/^\d{6}$/) }).parse(req.body);
    const [user] = await db.select().from(users).where(eq(users.id, req.user!.id)).limit(1);
    if (!user?.mfaSecret) {
      throw new AppError('MFA setup has not started', 400, 'MFA_NOT_SETUP');
    }
    const secret = decrypt(user.mfaSecret);
    if (!verifyTotp(secret, body.code)) {
      throw new AppError('Invalid MFA code', 401, 'INVALID_MFA_CODE');
    }
    await db
      .update(users)
      .set({ mfaEnabled: true, updatedAt: new Date() })
      .where(eq(users.id, req.user!.id));
    await recordAuditLog({
      userId: req.user!.id,
      action: 'user.mfa.enabled',
      resourceType: 'user',
      resourceId: req.user!.id,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    res.json({ ok: true, mfaEnabled: true });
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
