import { Router } from 'express';
import authRoutes from './auth.routes';
import clientRoutes from './client.routes';
import userRoutes from './user.routes';
import sessionRoutes from './session.routes';
import consentRoutes from './consent.routes';
import organizationRoutes from './organization.routes';
import adminRoutes from './admin.routes';
import rbacRoutes from './rbac.routes';
import { rateLimit } from '../middleware/rate-limit.middleware';
import { pool } from '../infrastructure/database/client';

const router = Router();

router.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'unipass-api' });
});

router.get('/ready', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', service: 'unipass-api' });
  } catch {
    res.status(503).json({ status: 'degraded', service: 'unipass-api' });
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
