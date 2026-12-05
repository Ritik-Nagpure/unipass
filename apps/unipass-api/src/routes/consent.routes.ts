import { Router, Request, Response, NextFunction } from 'express';
import { eq, and, isNull } from 'drizzle-orm';
import { db } from '../infrastructure/database/client';
import { userConsents, oauthClients } from '../infrastructure/database/schema';
import { requireAuth } from '../middleware/auth.middleware';

const router = Router();
router.use(requireAuth);

router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const rows = await db
      .select({
        id: userConsents.id,
        clientId: userConsents.clientId,
        scopes: userConsents.scopes,
        grantedAt: userConsents.grantedAt,
        clientName: oauthClients.name,
        homepageUrl: oauthClients.homepageUrl,
      })
      .from(userConsents)
      .leftJoin(oauthClients, eq(userConsents.clientId, oauthClients.clientId))
      .where(and(eq(userConsents.userId, req.user!.id), isNull(userConsents.revokedAt)));

    res.json({ consents: rows });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    await db
      .update(userConsents)
      .set({ revokedAt: new Date() })
      .where(and(eq(userConsents.id, String(req.params.id)), eq(userConsents.userId, req.user!.id)));
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
