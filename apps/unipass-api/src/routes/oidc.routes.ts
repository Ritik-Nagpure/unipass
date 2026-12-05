import { Router, Request, Response, NextFunction } from 'express';
import { eq, and, isNull, gt } from 'drizzle-orm';
import { env } from '../config/env';
import { getJwks } from '../modules/keys/application/keys.service';
import { db } from '../infrastructure/database/client';
import { oauthTokens, users } from '../infrastructure/database/schema';
import { sha256 } from '../infrastructure/crypto/hashing';
import { AppError } from '../shared/errors/app-error';

const router = Router();

router.get('/.well-known/openid-configuration', (_req: Request, res: Response) => {
  const issuer = env.APP_URL;
  res.json({
    issuer,
    authorization_endpoint: `${issuer}/oauth/authorize`,
    token_endpoint: `${issuer}/oauth/token`,
    userinfo_endpoint: `${issuer}/oauth/userinfo`,
    revocation_endpoint: `${issuer}/oauth/revoke`,
    jwks_uri: `${issuer}/.well-known/jwks.json`,
    response_types_supported: ['code'],
    subject_types_supported: ['public'],
    id_token_signing_alg_values_supported: ['RS256'],
    scopes_supported: ['openid', 'profile', 'email', 'offline_access'],
    token_endpoint_auth_methods_supported: ['client_secret_post', 'client_secret_basic', 'none'],
    code_challenge_methods_supported: ['S256', 'plain'],
  });
});

router.get('/.well-known/jwks.json', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const jwks = await getJwks();
    res.json(jwks);
  } catch (err) {
    next(err);
  }
});

router.get('/oauth/userinfo', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const auth = req.headers.authorization;
    if (!auth?.startsWith('Bearer ')) {
      throw new AppError('Missing bearer token', 401, 'UNAUTHORIZED');
    }
    const tokenHash = sha256(auth.slice(7));
    const now = new Date();

    const rows = await db
      .select({
        userId: users.id,
        email: users.email,
        emailVerified: users.emailVerified,
        firstName: users.firstName,
        lastName: users.lastName,
        avatarUrl: users.avatarUrl,
      })
      .from(oauthTokens)
      .innerJoin(users, eq(oauthTokens.userId, users.id))
      .where(
        and(
          eq(oauthTokens.tokenHash, tokenHash),
          eq(oauthTokens.tokenType, 'access'),
          isNull(oauthTokens.revokedAt),
          gt(oauthTokens.expiresAt, now)
        )
      )
      .limit(1);

    if (rows.length === 0) {
      throw new AppError('Invalid or expired access token', 401, 'INVALID_TOKEN');
    }

    const u = rows[0];
    res.json({
      sub: u.userId,
      email: u.email,
      email_verified: u.emailVerified,
      given_name: u.firstName,
      family_name: u.lastName,
      name: `${u.firstName} ${u.lastName}`.trim() || u.email,
      picture: u.avatarUrl,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
