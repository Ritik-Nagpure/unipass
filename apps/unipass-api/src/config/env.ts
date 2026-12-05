import dotenv from 'dotenv';
dotenv.config();

import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  APP_URL: z.string().url().default('http://localhost:3001'),
  DATABASE_URL: z.string().default(''),
  JWT_SECRET: z.string().min(32).default('dev-jwt-secret-change-in-production-32chars'),
  ENCRYPTION_KEY: z.string().min(32).default('dev-encryption-key-32-bytes-long!'),
  SESSION_TTL_SECONDS: z.coerce.number().int().min(300).max(30 * 24 * 60 * 60).default(60 * 60 * 24 * 7),
  GOOGLE_CLIENT_ID: z.string().default(''),
  GOOGLE_CLIENT_SECRET: z.string().default(''),
  GITHUB_CLIENT_ID: z.string().default(''),
  GITHUB_CLIENT_SECRET: z.string().default(''),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  throw new Error(`Invalid environment configuration:\n${parsed.error.issues.map((issue) => `- ${issue.path.join('.')}: ${issue.message}`).join('\n')}`);
}

export const env = {
  ...parsed.data,
  APP_URL: parsed.data.APP_URL.replace(/\/$/, ''),
};

if (env.NODE_ENV === 'production') {
  if (env.JWT_SECRET === 'dev-jwt-secret-change-in-production-32chars') {
    throw new Error('Production requires a secure JWT_SECRET');
  }
  if (env.ENCRYPTION_KEY === 'dev-encryption-key-32-bytes-long!') {
    throw new Error('Production requires a secure ENCRYPTION_KEY');
  }
  if (!env.DATABASE_URL) {
    throw new Error('Production requires DATABASE_URL');
  }
}
