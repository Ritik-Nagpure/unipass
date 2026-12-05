import { Router, Request, Response, NextFunction } from 'express';
import { eq, and, isNull, desc } from 'drizzle-orm';
import { db } from '../infrastructure/database/client';
import { sessions } from '../infrastructure/database/schema';
import { requireAuth } from '../middleware/auth.middleware';

const router = Router();
router.use(requireAuth);

router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const rows = await db
      .select({
        id: sessions.id,
        ipAddress: sessions.ipAddress,
        userAgent: sessions.userAgent,
        createdAt: sessions.createdAt,
        lastActiveAt: sessions.lastActiveAt,
        expiresAt: sessions.expiresAt,
      })
      .from(sessions)
      .where(and(eq(sessions.userId, req.user!.id), isNull(sessions.revokedAt)))
      .orderBy(desc(sessions.lastActiveAt));

    res.json({
      sessions: rows.map((s) => ({
        ...s,
        isCurrent: s.id === req.sessionId,
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    await db
      .update(sessions)
      .set({ revokedAt: new Date() })
      .where(and(eq(sessions.id, String(req.params.id)), eq(sessions.userId, req.user!.id)));
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
