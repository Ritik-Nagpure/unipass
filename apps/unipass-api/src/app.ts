import express from 'express';
import path from 'path';
import fs from 'fs';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { env } from './config/env';
import apiRoutes from './routes';
import oauthRoutes from './routes/oauth.routes';
import oidcRoutes from './routes/oidc.routes';
import { optionalAuth } from './middleware/auth.middleware';
import { csrfProtection } from './middleware/csrf.middleware';
import { errorMiddleware } from './middleware/error.middleware';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        try {
          const reqOrigin = new URL(origin).origin;
          const appOrigin = new URL(env.APP_URL).origin;
          if (reqOrigin === appOrigin || origin.includes('onrender.com') || env.NODE_ENV !== 'production') {
            return callback(null, true);
          }
          return callback(null, false);
        } catch {
          return callback(null, false);
        }
      },
      credentials: true,
    })
  );
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());
  app.use(csrfProtection);
  app.use(optionalAuth);

  // OIDC Discovery, JWKS, and UserInfo
  app.use('/', oidcRoutes);

  // OAuth 2.0 Authorization Server for 3rd-party apps
  app.use('/oauth', oauthRoutes);

  // REST API
  app.use('/api', apiRoutes);

  // Serve built React UI from public/
  const candidates = [
    path.resolve(process.cwd(), 'apps/unipass-api/public'),
    path.resolve(__dirname, '../public'),
    path.resolve(__dirname, '../../public'),
  ];
  const publicDir = candidates.find((dir) => fs.existsSync(path.join(dir, 'index.html')));

  if (publicDir) {
    app.use(express.static(publicDir));
    app.get('/{*splat}', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/oauth/') || req.path.startsWith('/.well-known')) {
        return next();
      }
      res.sendFile(path.join(publicDir, 'index.html'));
    });
  } else {
    app.get('/', (_req, res) => {
      res.status(200).send('UniPass API is running. Build UI to populate public/ folder.');
    });
  }

  app.use(errorMiddleware);

  return app;
}
