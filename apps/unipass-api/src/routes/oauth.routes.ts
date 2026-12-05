import { Router, Request, Response, NextFunction } from 'express';
import { eq, and, isNull, gt } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../infrastructure/database/client';
import {
  oauthClients,
  oauthAuthorizationCodes,
  oauthTokens,
  userConsents,
  users,
} from '../infrastructure/database/schema';
import { sha256, sha256Base64Url, verifyPassword } from '../infrastructure/crypto/hashing';
import { randomToken } from '../infrastructure/crypto/random';
import { signJwt } from '../modules/keys/application/keys.service';
import { env } from '../config/env';
import { AppError } from '../shared/errors/app-error';
import { requireAuth } from '../middleware/auth.middleware';
import { recordAuditLog } from '../modules/audit/application/audit.service';

const router = Router();

router.get('/authorize', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const clientId = req.query.client_id as string | undefined;
    const redirectUri = req.query.redirect_uri as string | undefined;
    const responseType = (req.query.response_type as string | undefined) || 'code';
    const scope = (req.query.scope as string | undefined) || 'openid profile email';
    const state = (req.query.state as string | undefined) || '';
    const codeChallenge = req.query.code_challenge as string | undefined;
    const codeChallengeMethod = (req.query.code_challenge_method as string | undefined) || 'S256';
    const nonce = req.query.nonce as string | undefined;

    if (!clientId || !redirectUri || responseType !== 'code') {
      throw new AppError('Invalid OAuth authorization request', 400, 'INVALID_REQUEST');
    }

    const [client] = await db
      .select()
      .from(oauthClients)
      .where(eq(oauthClients.clientId, clientId))
      .limit(1);

    if (!client) {
      throw new AppError('Unknown client_id', 400, 'INVALID_CLIENT');
    }
    if (!client.redirectUris.includes(redirectUri)) {
      throw new AppError('Invalid redirect_uri', 400, 'INVALID_REDIRECT_URI');
    }

    if (!req.user) {
      const returnTo = `/oauth/authorize?${new URLSearchParams(
        req.query as Record<string, string>
      ).toString()}`;
      res.redirect(`/auth?returnTo=${encodeURIComponent(returnTo)}`);
      return;
    }

    const requestedScopes = scope.split(/\s+/).filter(Boolean);
    const [consent] = await db
      .select()
      .from(userConsents)
      .where(
        and(
          eq(userConsents.userId, req.user.id),
          eq(userConsents.clientId, clientId),
          isNull(userConsents.revokedAt)
        )
      )
      .limit(1);

    const hasAllScopes =
      consent && requestedScopes.every((s) => consent.scopes.includes(s));

    if (!hasAllScopes) {
      const consentParams = new URLSearchParams({
        client_id: clientId,
        client_name: client.name,
        redirect_uri: redirectUri,
        scope,
        state,
        ...(codeChallenge ? { code_challenge: codeChallenge, code_challenge_method: codeChallengeMethod } : {}),
        ...(nonce ? { nonce } : {}),
      });
      res.redirect(`/oauth-consent?${consentParams.toString()}`);
      return;
    }

    const code = randomToken(24);
    await db.insert(oauthAuthorizationCodes).values({
      codeHash: sha256(code),
      clientId,
      userId: req.user.id,
      redirectUri,
      scope,
      codeChallenge: codeChallenge || null,
      codeChallengeMethod: codeChallenge ? codeChallengeMethod : null,
      nonce: nonce || null,
      expiresAt: new Date(Date.now() + 5 * 60_000),
    });

    const target = new URL(redirectUri);
    target.searchParams.set('code', code);
    if (state) target.searchParams.set('state', state);
    res.redirect(target.toString());
  } catch (err) {
    next(err);
  }
});

const consentSchema = z.object({
  clientId: z.string().min(1),
  redirectUri: z.string().url(),
  scope: z.string().default('openid profile email'),
  state: z.string().optional(),
  codeChallenge: z.string().optional(),
  codeChallengeMethod: z.string().optional(),
  nonce: z.string().optional(),
  approved: z.boolean(),
});

router.post('/consent', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const body = consentSchema.parse(req.body);
    const [client] = await db
      .select()
      .from(oauthClients)
      .where(eq(oauthClients.clientId, body.clientId))
      .limit(1);

    if (!client || !client.redirectUris.includes(body.redirectUri)) {
      throw new AppError('Invalid client or redirect_uri', 400, 'INVALID_CLIENT');
    }

    const target = new URL(body.redirectUri);
    if (!body.approved) {
      target.searchParams.set('error', 'access_denied');
      if (body.state) target.searchParams.set('state', body.state);
      res.json({ redirectUrl: target.toString() });
      return;
    }

    const scopes = body.scope.split(/\s+/).filter(Boolean);
    const existing = await db
      .select()
      .from(userConsents)
      .where(
        and(
          eq(userConsents.userId, req.user!.id),
          eq(userConsents.clientId, body.clientId)
        )
      )
      .limit(1);

    if (existing.length > 0) {
      await db
        .update(userConsents)
        .set({ scopes, revokedAt: null, grantedAt: new Date() })
        .where(eq(userConsents.id, existing[0].id));
    } else {
      await db.insert(userConsents).values({
        userId: req.user!.id,
        clientId: body.clientId,
        scopes,
      });
    }

    const code = randomToken(24);
    await db.insert(oauthAuthorizationCodes).values({
      codeHash: sha256(code),
      clientId: body.clientId,
      userId: req.user!.id,
      redirectUri: body.redirectUri,
      scope: body.scope,
      codeChallenge: body.codeChallenge || null,
      codeChallengeMethod: body.codeChallenge ? body.codeChallengeMethod || 'S256' : null,
      nonce: body.nonce || null,
      expiresAt: new Date(Date.now() + 5 * 60_000),
    });

    await recordAuditLog({
      userId: req.user!.id,
      action: 'oauth.consent.granted',
      resourceType: 'oauth_client',
      resourceId: body.clientId,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    target.searchParams.set('code', code);
    if (body.state) target.searchParams.set('state', body.state);
    res.json({ redirectUrl: target.toString() });
  } catch (err) {
    next(err);
  }
});

router.post('/token', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const grantType = req.body.grant_type as string | undefined;
    let clientId = req.body.client_id as string | undefined;
    let clientSecret = req.body.client_secret as string | undefined;

    if (req.headers.authorization?.startsWith('Basic ')) {
      const decoded = Buffer.from(req.headers.authorization.slice(6), 'base64').toString('utf8');
      const idx = decoded.indexOf(':');
      if (idx !== -1) {
        clientId = clientId || decoded.slice(0, idx);
        clientSecret = clientSecret || decoded.slice(idx + 1);
      }
    }

    if (!clientId) {
      throw new AppError('Missing client_id', 400, 'INVALID_CLIENT');
    }

    const [client] = await db
      .select()
      .from(oauthClients)
      .where(eq(oauthClients.clientId, clientId))
      .limit(1);

    if (!client) {
      throw new AppError('Invalid client', 401, 'INVALID_CLIENT');
    }

    if (client.isConfidential && client.clientSecretHash) {
      if (!clientSecret || !(await verifyPassword(clientSecret, client.clientSecretHash))) {
        throw new AppError('Invalid client credentials', 401, 'INVALID_CLIENT');
      }
    }

    if (grantType === 'authorization_code') {
      const code = req.body.code as string | undefined;
      const redirectUri = req.body.redirect_uri as string | undefined;
      const codeVerifier = req.body.code_verifier as string | undefined;

      if (!code || !redirectUri) {
        throw new AppError('Missing code or redirect_uri', 400, 'INVALID_REQUEST');
      }

      const [authCode] = await db
        .select()
        .from(oauthAuthorizationCodes)
        .where(
          and(
            eq(oauthAuthorizationCodes.codeHash, sha256(code)),
            eq(oauthAuthorizationCodes.clientId, clientId),
            isNull(oauthAuthorizationCodes.usedAt),
            gt(oauthAuthorizationCodes.expiresAt, new Date())
          )
        )
        .limit(1);

      if (!authCode || authCode.redirectUri !== redirectUri) {
        throw new AppError('Invalid or expired authorization code', 400, 'INVALID_GRANT');
      }

      if (authCode.codeChallenge) {
        if (!codeVerifier) {
          throw new AppError('Missing code_verifier', 400, 'INVALID_GRANT');
        }
        const computed =
          authCode.codeChallengeMethod === 'plain'
            ? codeVerifier
            : sha256Base64Url(codeVerifier);
        if (computed !== authCode.codeChallenge) {
          throw new AppError('PKCE verification failed', 400, 'INVALID_GRANT');
        }
      }

      await db
        .update(oauthAuthorizationCodes)
        .set({ usedAt: new Date() })
        .where(eq(oauthAuthorizationCodes.id, authCode.id));

      const [user] = await db
        .select()
        .from(users)
        .where(eq(users.id, authCode.userId))
        .limit(1);

      const accessToken = randomToken(32);
      const refreshToken = randomToken(32);

      await db.insert(oauthTokens).values([
        {
          tokenHash: sha256(accessToken),
          tokenType: 'access',
          clientId,
          userId: authCode.userId,
          scope: authCode.scope,
          expiresAt: new Date(Date.now() + 3600 * 1000),
        },
        {
          tokenHash: sha256(refreshToken),
          tokenType: 'refresh',
          clientId,
          userId: authCode.userId,
          scope: authCode.scope,
          expiresAt: new Date(Date.now() + 30 * 24 * 3600 * 1000),
        },
      ]);

      const idToken = await signJwt({
        iss: env.APP_URL,
        sub: authCode.userId,
        aud: clientId,
        email: user?.email,
        email_verified: user?.emailVerified,
        name: user ? `${user.firstName} ${user.lastName}`.trim() || user.email : undefined,
        ...(authCode.nonce ? { nonce: authCode.nonce } : {}),
      });

      res.json({
        access_token: accessToken,
        token_type: 'Bearer',
        expires_in: 3600,
        refresh_token: refreshToken,
        id_token: idToken,
        scope: authCode.scope,
      });
      return;
    }

    if (grantType === 'refresh_token') {
      const rt = req.body.refresh_token as string | undefined;
      if (!rt) {
        throw new AppError('Missing refresh_token', 400, 'INVALID_REQUEST');
      }

      const [tokenRow] = await db
        .select()
        .from(oauthTokens)
        .where(
          and(
            eq(oauthTokens.tokenHash, sha256(rt)),
            eq(oauthTokens.tokenType, 'refresh'),
            eq(oauthTokens.clientId, clientId),
            isNull(oauthTokens.revokedAt),
            gt(oauthTokens.expiresAt, new Date())
          )
        )
        .limit(1);

      if (!tokenRow) {
        throw new AppError('Invalid or expired refresh_token', 400, 'INVALID_GRANT');
      }

      const accessToken = randomToken(32);
      await db.insert(oauthTokens).values({
        tokenHash: sha256(accessToken),
        tokenType: 'access',
        clientId,
        userId: tokenRow.userId,
        scope: tokenRow.scope,
        expiresAt: new Date(Date.now() + 3600 * 1000),
      });

      res.json({
        access_token: accessToken,
        token_type: 'Bearer',
        expires_in: 3600,
        scope: tokenRow.scope,
      });
      return;
    }

    throw new AppError('Unsupported grant_type', 400, 'UNSUPPORTED_GRANT_TYPE');
  } catch (err) {
    next(err);
  }
});

router.post('/revoke', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const token = req.body.token as string | undefined;
    if (token) {
      await db
        .update(oauthTokens)
        .set({ revokedAt: new Date() })
        .where(eq(oauthTokens.tokenHash, sha256(token)));
    }
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
