import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { env, isProduction } from './config/env.js';
import { isInlineSafe, UPLOAD_DIR } from './lib/storage.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import apiRoutes from './routes/index.js';

/** backend/../frontend/dist — same relative location from src/ and dist/. */
const FRONTEND_DIST = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../frontend/dist');

/** Any path except the API, Socket.IO and uploads: those must never get index.html. */
const SPA_ROUTE = /^\/(?!api(?:\/|$)|socket\.io(?:\/|$)|uploads(?:\/|$)).*/;

export function createApp(): Express {
  const app = express();

  if (isProduction) app.set('trust proxy', 1); // behind the host's load balancer

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          // Avatars and S3 attachments live on other https origins.
          'img-src': ["'self'", 'data:', 'blob:', 'https:'],
          'media-src': ["'self'", 'blob:', 'https:'],
        },
      },
      // Lets the Vite dev server (same site, other port) load /uploads.
      crossOriginResourcePolicy: { policy: 'same-site' },
    }),
  );
  if (!isProduction) app.use(cors({ origin: env.CLIENT_URL, credentials: true }));
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  app.use(
    '/uploads',
    express.static(UPLOAD_DIR, {
      index: false,
      fallthrough: false,
      setHeaders: (res, filePath) => {
        const type = res.getHeader('Content-Type');
        if (typeof type !== 'string' || !isInlineSafe(type)) {
          res.setHeader('Content-Disposition', `attachment; filename="${path.basename(filePath)}"`);
        }
      },
    }),
  );

  app.use('/api', apiRoutes);
  app.use('/api', notFoundHandler);

  if (isProduction && existsSync(FRONTEND_DIST)) {
    app.use(express.static(FRONTEND_DIST, { index: false }));
    app.get(SPA_ROUTE, (_req, res) => {
      res.sendFile(path.join(FRONTEND_DIST, 'index.html'));
    });
  }

  app.use(errorHandler);
  return app;
}
