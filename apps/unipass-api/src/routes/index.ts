import { Router } from 'express';
import { sql } from 'drizzle-orm';
import authRoutes from './auth.routes';
import clientRoutes from './client.routes';
import userRoutes from './user.routes';
import sessionRoutes from './session.routes';
import consentRoutes from './consent.routes';
import organizationRoutes from './organization.routes';
import adminRoutes from './admin.routes';
import rbacRoutes from './rbac.routes';
import { rateLimit } from '../middleware/rate-limit.middleware';
import { db } from '../infrastructure/database/client';
import { env } from '../config/env';

const router = Router();

router.get('/health', async (_req, res) => {
  if (!env.DATABASE_URL) {
    res.json({ status: 'ok', service: 'unipass-api', db: 'unconfigured' });
    return;
  }
  try {
    await db.execute(sql`SELECT 1`);
    res.json({ status: 'ok', service: 'unipass-api', db: 'connected' });
  } catch {
    res.status(503).json({ status: 'degraded', service: 'unipass-api', db: 'error' });
  }
});

router.use('/auth', rateLimit(60, 60_000), authRoutes);
router.use('/clients', clientRoutes);
router.use('/users', userRoutes);
router.use('/sessions', sessionRoutes);
router.use('/consents', consentRoutes);
router.use('/organizations', organizationRoutes);
router.use('/admin', adminRoutes);
router.use('/rbac', rbacRoutes);

export default router;
