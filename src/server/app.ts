import express, { type Express } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { openApiSpec, renderSwaggerHtml } from './openapi.ts';
import { createApiRouter } from './routes/api.ts';
import type { ExchangeRateService } from './services/exchangeRateService.ts';

function getAllowedOrigins(): Set<string> {
  const origins = new Set<string>([
    'http://localhost:3000',
    'http://127.0.0.1:3000',
  ]);

  if (process.env.APP_URL && process.env.APP_URL.startsWith('http')) {
    origins.add(process.env.APP_URL.replace(/\/+$/, ''));
  }

  if (process.env.ALLOWED_ORIGINS) {
    for (const item of process.env.ALLOWED_ORIGINS.split(',')) {
      const trimmed = item.trim().replace(/\/+$/, '');
      if (trimmed) origins.add(trimmed);
    }
  }

  return origins;
}

export function createExpressApp(
  db: DatabaseSync,
  options?: { rateService?: ExchangeRateService }
): Express {
  const app = express();
  const allowedOrigins = getAllowedOrigins();

  app.use(express.json({ limit: '1mb' }));

  // Strict CORS middleware: never wildcard on authenticated endpoints
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin) {
      const normalized = origin.replace(/\/+$/, '');
      const host = req.headers['x-forwarded-host'] || req.headers.host;
      const sameHost =
        typeof host === 'string' &&
        (normalized === `https://${host}` || normalized === `http://${host}`);

      if (allowedOrigins.has(normalized) || sameHost) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader(
          'Access-Control-Allow-Methods',
          'GET, POST, PUT, PATCH, DELETE, OPTIONS'
        );
        res.setHeader(
          'Access-Control-Allow-Headers',
          'Content-Type, Authorization'
        );
      }
    }

    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // Cold-start & health monitoring endpoint
  app.get('/health', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      service: 'colocdz-api',
      timestamp: new Date().toISOString(),
    });
  });

  // OpenAPI JSON & Swagger UI (/docs)
  app.get('/api/openapi.json', (_req, res) => {
    res.status(200).json(openApiSpec);
  });

  app.get('/docs', (_req, res) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.status(200).send(renderSwaggerHtml());
  });

  app.use('/api', createApiRouter(db, options?.rateService));

  return app;
}
