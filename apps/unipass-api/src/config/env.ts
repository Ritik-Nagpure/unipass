import dotenv from 'dotenv';
dotenv.config();

export const env = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  PORT: Number(process.env.PORT || 3001),
  APP_URL: (process.env.APP_URL || 'http://localhost:3001').replace(/\/$/, ''),
  DATABASE_URL: process.env.DATABASE_URL || '',
  JWT_SECRET: process.env.JWT_SECRET || 'dev-jwt-secret-change-in-production-32chars',
  ENCRYPTION_KEY: process.env.ENCRYPTION_KEY || 'dev-encryption-key-32-bytes-long!',
  SESSION_TTL_SECONDS: Number(process.env.SESSION_TTL_SECONDS || 60 * 60 * 24 * 7), // 7 days
  GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID || '',
  GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET || '',
  GITHUB_CLIENT_ID: process.env.GITHUB_CLIENT_ID || '',
  GITHUB_CLIENT_SECRET: process.env.GITHUB_CLIENT_SECRET || '',
};
