import { Router, Request, Response, NextFunction } from 'express';
import { eq, and } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../infrastructure/database/client';
import { roles, userRoles } from '../infrastructure/database/schema';
import { requireAuth, requireAdmin } from '../middleware/auth.middleware';

const router = Router();
router.use(requireAuth);

router.get('/roles', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const rows = await db.select().from(roles);
    res.json({ roles: rows });
  } catch (err) {
    next(err);
  }
});

router.post('/roles', requireAdmin, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const body = z
      .object({
        name: z.string().min(1).max(80),
        description: z.string().max(255).optional(),
        clientId: z.string().optional(),
        permissions: z.array(z.string()).default([]),
      })
      .parse(req.body);

    const [created] = await db
      .insert(roles)
      .values({
        name: body.name,
        description: body.description || null,
        clientId: body.clientId || null,
        permissions: body.permissions,
      })
      .returning();

    res.status(201).json({ role: created });
  } catch (err) {
    next(err);
  }
});

router.post('/assign', requireAdmin, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const body = z
      .object({
        userId: z.string().uuid(),
        roleId: z.string().uuid(),
      })
      .parse(req.body);

    const [assigned] = await db
      .insert(userRoles)
      .values({ userId: body.userId, roleId: body.roleId })
      .onConflictDoNothing()
      .returning();

    res.status(201).json({ assignment: assigned || { ok: true } });
  } catch (err) {
    next(err);
  }
});

router.get('/my-roles', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const rows = await db
      .select({
        id: userRoles.id,
        roleId: roles.id,
        name: roles.name,
        clientId: roles.clientId,
        permissions: roles.permissions,
        assignedAt: userRoles.assignedAt,
      })
      .from(userRoles)
      .innerJoin(roles, eq(userRoles.roleId, roles.id))
      .where(eq(userRoles.userId, req.user!.id));

    res.json({ roles: rows });
  } catch (err) {
    next(err);
  }
});

router.delete('/my-roles/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    await db
      .delete(userRoles)
      .where(and(eq(userRoles.id, String(req.params.id)), eq(userRoles.userId, req.user!.id)));
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
