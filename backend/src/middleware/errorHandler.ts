import type { ErrorRequestHandler, RequestHandler } from 'express';
import mongoose from 'mongoose';
import multer from 'multer';
import { ZodError, flattenError } from 'zod';
import type { ApiErrorBody } from '../types/api.js';
import { HttpError } from '../utils/HttpError.js';

/** Unknown /api routes. */
export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(HttpError.notFound(`Route ${req.method} ${req.originalUrl} not found`));
};

function toHttpError(err: unknown): HttpError {
  if (err instanceof HttpError) return err;

  if (err instanceof ZodError) {
    const first = err.issues[0];
    const message = first ? `${first.path.join('.') || 'input'}: ${first.message}` : 'Invalid input';
    return new HttpError(400, 'VALIDATION_ERROR', message, flattenError(err));
  }

  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return new HttpError(413, 'FILE_TOO_LARGE', 'File is larger than 10 MB');
    }
    return new HttpError(400, 'UPLOAD_ERROR', err.message);
  }

  if (err instanceof mongoose.Error.CastError) {
    return new HttpError(400, 'INVALID_ID', `Invalid value for ${err.path}`);
  }

  if (typeof err === 'object' && err !== null) {
    const e = err as { type?: string; status?: number; code?: number };
    // body-parser errors
    if (e.type === 'entity.too.large') return new HttpError(413, 'PAYLOAD_TOO_LARGE', 'Request body is too large');
    if (e.type === 'entity.parse.failed') return new HttpError(400, 'INVALID_JSON', 'Malformed JSON body');
    // Duplicate key (e.g. a unique index race)
    if (e.code === 11000) return new HttpError(409, 'CONFLICT', 'Resource already exists');
    // Other client errors raised by Express middleware (e.g. express.static's 404).
    if (typeof e.status === 'number' && e.status >= 400 && e.status < 500) {
      return e.status === 404
        ? HttpError.notFound()
        : new HttpError(e.status, 'BAD_REQUEST', 'Bad request');
    }
  }

  return new HttpError(500, 'INTERNAL_ERROR', 'Something went wrong');
}

export const errorHandler: ErrorRequestHandler = (err, _req, res, next) => {
  if (res.headersSent) {
    next(err);
    return;
  }
  const httpError = toHttpError(err);
  if (httpError.status >= 500) console.error(err);

  const body: ApiErrorBody = { error: { code: httpError.code, message: httpError.message } };
  if (httpError.details !== undefined) body.error.details = httpError.details;
  res.status(httpError.status).json(body);
};
