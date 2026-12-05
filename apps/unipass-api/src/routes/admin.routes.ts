import { Router, Request, Response, NextFunction } from 'express';
import { eq, desc, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../infrastructure/database/client';
import { users, oauthClients, sessions, organizations, auditLogs } from '../infrastructure/database/schema';
import { requireAdmin } from '../middleware/auth.middleware';

const router = Router();
router.use(requireAdmin);

router.get('/stats', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const [u] = await db.select({ count: sql<number>`count(*)::int` }).from(users);
    const [c] = await db.select({ count: sql<number>`count(*)::int` }).from(oauthClients);
    const [s] = await db.select({ count: sql<number>`count(*)::int` }).from(sessions);
    const [o] = await db.select({ count: sql<number>`count(*)::int` }).from(organizations);

    res.json({
      stats: {
        users: u?.count ?? 0,
        clients: c?.count ?? 0,
        sessions: s?.count ?? 0,
        organizations: o?.count ?? 0,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/users', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const rows = await db
      .select({
        id: users.id,
        email: users.email,
        firstName: users.firstName,
        lastName: users.lastName,
        role: users.role,
        status: users.status,
        mfaEnabled: users.mfaEnabled,
        createdAt: users.createdAt,
      })
      .from(users)
      .orderBy(desc(users.createdAt))
      .limit(100);
    res.json({ users: rows });
  } catch (err) {
    next(err);
  }
});

router.patch('/users/:id/role', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const body = z.object({ role: z.enum(['user', 'admin']) }).parse(req.body);
    const [updated] = await db
      .update(users)
      .set({ role: body.role, updatedAt: new Date() })
      .where(eq(users.id, String(req.params.id)))
      .returning({ id: users.id, role: users.role });
    res.json({ user: updated });
  } catch (err) {
    next(err);
  }
});

router.patch('/users/:id/status', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const body = z.object({ status: z.enum(['active', 'suspended']) }).parse(req.body);
    const [updated] = await db
      .update(users)
      .set({ status: body.status, updatedAt: new Date() })
      .where(eq(users.id, String(req.params.id)))
      .returning({ id: users.id, status: users.status });
    res.json({ user: updated });
  } catch (err) {
    next(err);
  }
});

router.get('/audit-logs', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const rows = await db
      .select()
      .from(auditLogs)
      .orderBy(desc(auditLogs.createdAt))
      .limit(100);
    res.json({ logs: rows });
  } catch (err) {
    next(err);
  }
});

router.get('/clients', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const rows = await db
      .select({
        id: oauthClients.id,
        clientId: oauthClients.clientId,
        name: oauthClients.name,
        ownerId: oauthClients.ownerId,
        createdAt: oauthClients.createdAt,
      })
      .from(oauthClients)
      .orderBy(desc(oauthClients.createdAt));
    res.json({ clients: rows });
  } catch (err) {
    next(err);
  }
});

export default router;
