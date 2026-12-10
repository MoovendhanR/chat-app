import { rateLimit, type Options } from 'express-rate-limit';
import { isTest } from '../config/env.js';
import type { ApiErrorBody } from '../types/api.js';

const FIFTEEN_MINUTES = 15 * 60 * 1000;

const handler: Options['handler'] = (_req, res, _next, options) => {
  const body: ApiErrorBody = {
    error: { code: 'RATE_LIMITED', message: 'Too many requests, please try again later' },
  };
  res.status(options.statusCode).json(body);
};

const base = {
  windowMs: FIFTEEN_MINUTES,
  standardHeaders: 'draft-7' as const,
  legacyHeaders: false,
  handler,
  // The test suite signs up many users from one IP.
  skip: () => isTest,
};

/** Signup and login: 20 attempts per 15 minutes per IP. */
export const authLimiter = rateLimit({ ...base, limit: 20 });

/** Everything else under /api: 300 requests per 15 minutes per IP. */
export const apiLimiter = rateLimit({ ...base, limit: 300 });
