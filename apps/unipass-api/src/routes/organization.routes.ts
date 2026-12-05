import { Router, Request, Response, NextFunction } from 'express';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../infrastructure/database/client';
import { organizations, organizationMembers, authPolicies } from '../infrastructure/database/schema';
import { requireAuth } from '../middleware/auth.middleware';

const router = Router();
router.use(requireAuth);

router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const rows = await db
      .select({
        id: organizations.id,
        name: organizations.name,
        slug: organizations.slug,
        role: organizationMembers.role,
        createdAt: organizations.createdAt,
      })
      .from(organizationMembers)
      .innerJoin(organizations, eq(organizationMembers.organizationId, organizations.id))
      .where(eq(organizationMembers.userId, req.user!.id));

    res.json({ organizations: rows });
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const body = z
      .object({
        name: z.string().min(1).max(100),
        slug: z.string().min(2).max(60).regex(/^[a-z0-9-]+$/),
      })
      .parse(req.body);

    const [org] = await db
      .insert(organizations)
      .values({
        name: body.name,
        slug: body.slug,
        ownerId: req.user!.id,
      })
      .returning();

    await db.insert(organizationMembers).values({
      organizationId: org.id,
      userId: req.user!.id,
      role: 'owner',
    });

    await db.insert(authPolicies).values({
      organizationId: org.id,
      name: `${org.name} Default Policy`,
    });

    res.status(201).json({ organization: org });
  } catch (err) {
    next(err);
  }
});

export default router;
