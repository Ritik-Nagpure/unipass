import { Router, Request, Response, NextFunction } from 'express';
import { eq, and } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../infrastructure/database/client';
import { oauthClients } from '../infrastructure/database/schema';
import { hashPassword } from '../infrastructure/crypto/hashing';
import { randomToken } from '../infrastructure/crypto/random';
import { requireAuth } from '../middleware/auth.middleware';
import { AppError } from '../shared/errors/app-error';
import { recordAuditLog } from '../modules/audit/application/audit.service';

const router = Router();
router.use(requireAuth);

const createClientSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().max(500).optional(),
  homepageUrl: z.string().url().optional().or(z.literal('')),
  redirectUris: z.array(z.string().url()).min(1),
  allowedScopes: z.array(z.string()).optional(),
  isConfidential: z.boolean().optional().default(true),
});

router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const clients = await db
      .select({
        id: oauthClients.id,
        clientId: oauthClients.clientId,
        name: oauthClients.name,
        description: oauthClients.description,
        homepageUrl: oauthClients.homepageUrl,
        redirectUris: oauthClients.redirectUris,
        allowedScopes: oauthClients.allowedScopes,
        isConfidential: oauthClients.isConfidential,
        createdAt: oauthClients.createdAt,
        updatedAt: oauthClients.updatedAt,
      })
      .from(oauthClients)
      .where(eq(oauthClients.ownerId, req.user!.id));

    res.json({ clients });
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const body = createClientSchema.parse(req.body);
    const clientId = `up_${randomToken(12)}`;
    const rawSecret = body.isConfidential ? `ups_${randomToken(24)}` : null;
    const clientSecretHash = rawSecret ? await hashPassword(rawSecret) : null;

    const [created] = await db
      .insert(oauthClients)
      .values({
        clientId,
        clientSecretHash,
        name: body.name,
        description: body.description || null,
        homepageUrl: body.homepageUrl || null,
        redirectUris: body.redirectUris,
        allowedScopes: body.allowedScopes || ['openid', 'profile', 'email'],
        isConfidential: body.isConfidential,
        ownerId: req.user!.id,
      })
      .returning({
        id: oauthClients.id,
        clientId: oauthClients.clientId,
        name: oauthClients.name,
        description: oauthClients.description,
        homepageUrl: oauthClients.homepageUrl,
        redirectUris: oauthClients.redirectUris,
        allowedScopes: oauthClients.allowedScopes,
        isConfidential: oauthClients.isConfidential,
        createdAt: oauthClients.createdAt,
      });

    await recordAuditLog({
      userId: req.user!.id,
      action: 'client.create',
      resourceType: 'oauth_client',
      resourceId: created.id,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.status(201).json({ client: created, clientSecret: rawSecret });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const body = createClientSchema.partial().parse(req.body);
    const [updated] = await db
      .update(oauthClients)
      .set({
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.description !== undefined ? { description: body.description } : {}),
        ...(body.homepageUrl !== undefined ? { homepageUrl: body.homepageUrl || null } : {}),
        ...(body.redirectUris !== undefined ? { redirectUris: body.redirectUris } : {}),
        ...(body.allowedScopes !== undefined ? { allowedScopes: body.allowedScopes } : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(oauthClients.id, String(req.params.id)), eq(oauthClients.ownerId, req.user!.id)))
      .returning({
        id: oauthClients.id,
        clientId: oauthClients.clientId,
        name: oauthClients.name,
        description: oauthClients.description,
        homepageUrl: oauthClients.homepageUrl,
        redirectUris: oauthClients.redirectUris,
        allowedScopes: oauthClients.allowedScopes,
        isConfidential: oauthClients.isConfidential,
        updatedAt: oauthClients.updatedAt,
      });

    if (!updated) {
      throw new AppError('Application not found', 404, 'NOT_FOUND');
    }
    res.json({ client: updated });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/rotate-secret', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const rawSecret = `ups_${randomToken(24)}`;
    const clientSecretHash = await hashPassword(rawSecret);

    const [updated] = await db
      .update(oauthClients)
      .set({ clientSecretHash, updatedAt: new Date() })
      .where(and(eq(oauthClients.id, String(req.params.id)), eq(oauthClients.ownerId, req.user!.id)))
      .returning({ id: oauthClients.id });

    if (!updated) {
      throw new AppError('Application not found', 404, 'NOT_FOUND');
    }
    res.json({ clientSecret: rawSecret });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const [deleted] = await db
      .delete(oauthClients)
      .where(and(eq(oauthClients.id, String(req.params.id)), eq(oauthClients.ownerId, req.user!.id)))
      .returning({ id: oauthClients.id });

    if (!deleted) {
      throw new AppError('Application not found', 404, 'NOT_FOUND');
    }
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
