import path from 'path';
import fs from 'fs';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { createApp } from './app';
import { env } from './config/env';
import { db, pool } from './infrastructure/database/client';
import { logger } from './infrastructure/logging/logger';

async function bootstrap() {
  if (env.DATABASE_URL) {
    const candidates = [
      path.resolve(process.cwd(), 'apps/unipass-api/drizzle'),
      path.resolve(__dirname, '../drizzle'),
      path.resolve(__dirname, '../../drizzle'),
    ];
    const migrationsFolder = candidates.find((d) => fs.existsSync(d));
    if (migrationsFolder) {
      try {
        await migrate(db, { migrationsFolder });
        logger.info('Database migrations applied');
      } catch (err) {
        logger.error('Failed to apply database migrations', { err });
        throw err;
      }
    }
  }

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    logger.info(`UniPass server listening on port ${env.PORT} (${env.NODE_ENV})`);
  });

  const shutdown = async (signal: string) => {
    logger.info(`Received ${signal}, shutting down gracefully`);
    server.close(async () => {
      await pool.end().catch(() => undefined);
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

bootstrap().catch((err) => {
  logger.error('Failed to start UniPass server', { err });
  process.exit(1);
});
