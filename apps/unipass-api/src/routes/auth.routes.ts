import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { eq, and } from 'drizzle-orm';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { db } from '../infrastructure/database/client';
import { users, sessions, externalConnections, authPolicies } from '../infrastructure/database/schema';
import { hashPassword, verifyPassword, sha256 } from '../infrastructure/crypto/hashing';
import { randomToken } from '../infrastructure/crypto/random';
import { decrypt } from '../infrastructure/crypto/encryption';
import { env } from '../config/env';
import { AppError } from '../shared/errors/app-error';
import { requireAuth, SESSION_COOKIE_NAME } from '../middleware/auth.middleware';
import { recordAuditLog } from '../modules/audit/application/audit.service';

const router = Router();

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  firstName: z.string().min(1).max(100).optional().default(''),
  lastName: z.string().min(1).max(100).optional().default(''),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
  mfaCode: z.string().optional(),
  loginAs: z.enum(['user', 'admin']).optional().default('user'),
});

function verifyTotp(secretBase32: string, code: string): boolean {
  // RFC 6238 TOTP verification (30s step, 6 digits, +/- 1 window)
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const clean = secretBase32.replace(/=+$/, '').toUpperCase();
  let bits = '';
  for (const ch of clean) {
    const val = alphabet.indexOf(ch);
    if (val === -1) continue;
    bits += val.toString(2).padStart(5, '0');
  }
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) {
    bytes.push(parseInt(bits.slice(i, i + 8), 2));
  }
  const key = Buffer.from(bytes);
  const counter = Math.floor(Date.now() / 1000 / 30);

  for (let offset = -1; offset <= 1; offset++) {
    const buf = Buffer.alloc(8);
    buf.writeBigInt64BE(BigInt(counter + offset));
    const hmac = crypto.createHmac('sha1', key).update(buf).digest();
    const pos = hmac[hmac.length - 1] & 0x0f;
    const bin =
      ((hmac[pos] & 0x7f) << 24) |
      ((hmac[pos + 1] & 0xff) << 16) |
      ((hmac[pos + 2] & 0xff) << 8) |
      (hmac[pos + 3] & 0xff);
    const otp = (bin % 1_000_000).toString().padStart(6, '0');
    if (otp === code.trim()) return true;
  }
  return false;
}

async function createUserSession(
  req: Request,
  res: Response,
  user: { id: string; role: string; email: string }
): Promise<string> {
  const tokenHash = sha256(randomToken(32));
  const expiresAt = new Date(Date.now() + env.SESSION_TTL_SECONDS * 1000);

  const [session] = await db
    .insert(sessions)
    .values({
      userId: user.id,
      tokenHash,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'] || null,
      expiresAt,
    })
    .returning({ id: sessions.id });

  const jwtToken = jwt.sign(
    { sub: user.id, sid: session.id, role: user.role, email: user.email },
    env.JWT_SECRET,
    { expiresIn: env.SESSION_TTL_SECONDS }
  );

  res.cookie(SESSION_COOKIE_NAME, jwtToken, {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: env.SESSION_TTL_SECONDS * 1000,
  });

  return jwtToken;
}

router.post('/register', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const body = registerSchema.parse(req.body);
    const email = body.email.toLowerCase().trim();

    const policies = await db.select().from(authPolicies).limit(1);
    const minLen = policies[0]?.minPasswordLength ?? 8;
    if (body.password.length < minLen) {
      throw new AppError(`Password must be at least ${minLen} characters`, 400, 'WEAK_PASSWORD');
    }

    const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
    if (existing.length > 0) {
      throw new AppError('Email is already registered', 409, 'EMAIL_EXISTS');
    }

    const passwordHash = await hashPassword(body.password);
    const [created] = await db
      .insert(users)
      .values({
        email,
        passwordHash,
        firstName: body.firstName,
        lastName: body.lastName,
        role: 'user',
        emailVerified: false,
      })
      .returning({
        id: users.id,
        email: users.email,
        firstName: users.firstName,
        lastName: users.lastName,
        role: users.role,
        mfaEnabled: users.mfaEnabled,
      });

    await createUserSession(req, res, created);
    await recordAuditLog({
      userId: created.id,
      action: 'user.register',
      resourceType: 'user',
      resourceId: created.id,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.status(201).json({ user: created });
  } catch (err) {
    next(err);
  }
});

router.post('/login', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const body = loginSchema.parse(req.body);
    const email = body.email.toLowerCase().trim();

    const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (!user || !user.passwordHash) {
      throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }

    if (user.status !== 'active') {
      throw new AppError('Account is suspended', 403, 'ACCOUNT_SUSPENDED');
    }

    const valid = await verifyPassword(body.password, user.passwordHash);
    if (!valid) {
      throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }

    if (body.loginAs === 'admin' && user.role !== 'admin') {
      throw new AppError('Admin access required', 403, 'FORBIDDEN');
    }

    if (user.mfaEnabled && user.mfaSecret) {
      if (!body.mfaCode) {
        res.status(200).json({ mfaRequired: true });
        return;
      }
      const secret = decrypt(user.mfaSecret);
      const ok = verifyTotp(secret, body.mfaCode);
      if (!ok) {
        throw new AppError('Invalid MFA code', 401, 'INVALID_MFA_CODE');
      }
    }

    await createUserSession(req, res, user);
    await recordAuditLog({
      userId: user.id,
      action: 'user.login',
      resourceType: 'user',
      resourceId: user.id,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    res.json({
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        mfaEnabled: user.mfaEnabled,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post('/logout', async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (req.sessionId) {
      await db
        .update(sessions)
        .set({ revokedAt: new Date() })
        .where(eq(sessions.id, req.sessionId));
    }
    res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const connections = await db
      .select({
        id: externalConnections.id,
        provider: externalConnections.provider,
        email: externalConnections.email,
        createdAt: externalConnections.createdAt,
      })
      .from(externalConnections)
      .where(eq(externalConnections.userId, req.user!.id));

    res.json({
      user: req.user,
      connections,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/providers', (_req: Request, res: Response) => {
  res.json({
    google: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
    github: Boolean(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET),
  });
});

// --- Google OAuth2 Social Login ---
router.get('/google', (req: Request, res: Response) => {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
    res.redirect('/auth?error=' + encodeURIComponent('Google OAuth is not configured'));
    return;
  }
  const state = randomToken(16);
  const returnTo = typeof req.query.returnTo === 'string' ? req.query.returnTo : '/dashboard';
  res.cookie('oauth_state', JSON.stringify({ state, returnTo }), {
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 600_000,
    path: '/',
  });

  const params = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: `${env.APP_URL}/api/auth/google/callback`,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    access_type: 'offline',
    prompt: 'select_account',
  });
  res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
});

router.get('/google/callback', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const code = req.query.code as string | undefined;
    const state = req.query.state as string | undefined;
    const cookieRaw = req.cookies?.oauth_state;
    res.clearCookie('oauth_state', { path: '/' });

    if (!code || !state || !cookieRaw) {
      throw new AppError('Invalid OAuth state', 400, 'INVALID_OAUTH_STATE');
    }
    const parsedCookie = JSON.parse(cookieRaw) as { state: string; returnTo: string };
    if (parsedCookie.state !== state) {
      throw new AppError('OAuth state mismatch', 400, 'INVALID_OAUTH_STATE');
    }

    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        redirect_uri: `${env.APP_URL}/api/auth/google/callback`,
        grant_type: 'authorization_code',
      }),
    });
    const tokenData = (await tokenRes.json()) as { access_token?: string; refresh_token?: string };
    if (!tokenData.access_token) {
      throw new AppError('Failed to exchange Google code', 400, 'OAUTH_EXCHANGE_FAILED');
    }

    const userRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    const profile = (await userRes.json()) as {
      id: string;
      email: string;
      given_name?: string;
      family_name?: string;
      picture?: string;
    };

    const user = await upsertSocialUser({
      provider: 'google',
      providerAccountId: String(profile.id),
      email: profile.email,
      firstName: profile.given_name || '',
      lastName: profile.family_name || '',
      avatarUrl: profile.picture || null,
      accessToken: tokenData.access_token,
      refreshToken: tokenData.refresh_token || null,
      profile: profile as unknown as Record<string, unknown>,
    });

    if (user.status !== 'active') {
      res.redirect('/auth?error=' + encodeURIComponent('Account is suspended'));
      return;
    }

    await createUserSession(req, res, user);
    await recordAuditLog({
      userId: user.id,
      action: 'user.login.google',
      resourceType: 'user',
      resourceId: user.id,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    const redirectTarget = parsedCookie.returnTo?.startsWith('/') ? parsedCookie.returnTo : '/dashboard';
    res.redirect(redirectTarget);
  } catch (err) {
    const msg = err instanceof AppError ? err.message : 'Google login failed';
    res.redirect('/auth?error=' + encodeURIComponent(msg));
  }
});

// --- GitHub OAuth2 Social Login ---
router.get('/github', (req: Request, res: Response) => {
  if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET) {
    res.redirect('/auth?error=' + encodeURIComponent('GitHub OAuth is not configured'));
    return;
  }
  const state = randomToken(16);
  const returnTo = typeof req.query.returnTo === 'string' ? req.query.returnTo : '/dashboard';
  res.cookie('oauth_state', JSON.stringify({ state, returnTo }), {
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 600_000,
    path: '/',
  });

  const params = new URLSearchParams({
    client_id: env.GITHUB_CLIENT_ID,
    redirect_uri: `${env.APP_URL}/api/auth/github/callback`,
    scope: 'read:user user:email',
    state,
  });
  res.redirect(`https://github.com/login/oauth/authorize?${params.toString()}`);
});

router.get('/github/callback', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const code = req.query.code as string | undefined;
    const state = req.query.state as string | undefined;
    const cookieRaw = req.cookies?.oauth_state;
    res.clearCookie('oauth_state', { path: '/' });

    if (!code || !state || !cookieRaw) {
      throw new AppError('Invalid OAuth state', 400, 'INVALID_OAUTH_STATE');
    }
    const parsedCookie = JSON.parse(cookieRaw) as { state: string; returnTo: string };
    if (parsedCookie.state !== state) {
      throw new AppError('OAuth state mismatch', 400, 'INVALID_OAUTH_STATE');
    }

    const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        client_id: env.GITHUB_CLIENT_ID,
        client_secret: env.GITHUB_CLIENT_SECRET,
        code,
        redirect_uri: `${env.APP_URL}/api/auth/github/callback`,
      }),
    });
    const tokenData = (await tokenRes.json()) as { access_token?: string };
    if (!tokenData.access_token) {
      throw new AppError('Failed to exchange GitHub code', 400, 'OAUTH_EXCHANGE_FAILED');
    }

    const userRes = await fetch('https://api.github.com/user', {
      headers: {
        Authorization: `Bearer ${tokenData.access_token}`,
        Accept: 'application/vnd.github+json',
      },
    });
    const ghUser = (await userRes.json()) as {
      id: number;
      login: string;
      name?: string;
      email?: string;
      avatar_url?: string;
    };

    let email = ghUser.email;
    if (!email) {
      const emailsRes = await fetch('https://api.github.com/user/emails', {
        headers: {
          Authorization: `Bearer ${tokenData.access_token}`,
          Accept: 'application/vnd.github+json',
        },
      });
      const emails = (await emailsRes.json()) as Array<{
        email: string;
        primary: boolean;
        verified: boolean;
      }>;
      const primary = emails.find((e) => e.primary && e.verified) || emails[0];
      email = primary?.email;
    }

    if (!email) {
      throw new AppError('GitHub account has no accessible email', 400, 'NO_EMAIL');
    }

    const [firstName, ...rest] = (ghUser.name || ghUser.login || '').split(' ');
    const lastName = rest.join(' ');

    const user = await upsertSocialUser({
      provider: 'github',
      providerAccountId: String(ghUser.id),
      email,
      firstName,
      lastName,
      avatarUrl: ghUser.avatar_url || null,
      accessToken: tokenData.access_token,
      refreshToken: null,
      profile: ghUser as unknown as Record<string, unknown>,
    });

    if (user.status !== 'active') {
      res.redirect('/auth?error=' + encodeURIComponent('Account is suspended'));
      return;
    }

    await createUserSession(req, res, user);
    await recordAuditLog({
      userId: user.id,
      action: 'user.login.github',
      resourceType: 'user',
      resourceId: user.id,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    const redirectTarget = parsedCookie.returnTo?.startsWith('/') ? parsedCookie.returnTo : '/dashboard';
    res.redirect(redirectTarget);
  } catch (err) {
    const msg = err instanceof AppError ? err.message : 'GitHub login failed';
    res.redirect('/auth?error=' + encodeURIComponent(msg));
  }
});

async function upsertSocialUser(params: {
  provider: 'google' | 'github';
  providerAccountId: string;
  email: string;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
  accessToken: string;
  refreshToken: string | null;
  profile: Record<string, unknown>;
}): Promise<{ id: string; role: string; email: string; status: string }> {
  const email = params.email.toLowerCase().trim();

  const existingConn = await db
    .select()
    .from(externalConnections)
    .where(
      and(
        eq(externalConnections.provider, params.provider),
        eq(externalConnections.providerAccountId, params.providerAccountId)
      )
    )
    .limit(1);

  if (existingConn.length > 0) {
    await db
      .update(externalConnections)
      .set({
        accessToken: params.accessToken,
        refreshToken: params.refreshToken,
        profile: params.profile,
        updatedAt: new Date(),
      })
      .where(eq(externalConnections.id, existingConn[0].id));

    const [existingUser] = await db
      .select({ id: users.id, role: users.role, email: users.email, status: users.status })
      .from(users)
      .where(eq(users.id, existingConn[0].userId))
      .limit(1);
    return existingUser;
  }

  let [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (!user) {
    [user] = await db
      .insert(users)
      .values({
        email,
        firstName: params.firstName,
        lastName: params.lastName,
        avatarUrl: params.avatarUrl,
        emailVerified: true,
      })
      .returning();
  }

  await db.insert(externalConnections).values({
    userId: user.id,
    provider: params.provider,
    providerAccountId: params.providerAccountId,
    email,
    accessToken: params.accessToken,
    refreshToken: params.refreshToken,
    profile: params.profile,
  });

  return { id: user.id, role: user.role, email: user.email, status: user.status };
}

export default router;
