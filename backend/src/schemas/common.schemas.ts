import { z } from 'zod';

export const objectId = z
  .string()
  .regex(/^[a-f\d]{24}$/i, 'Invalid id')
  .transform((value) => value.toLowerCase());

export const idParams = z.object({ id: objectId });

/** Absolute http(s) URL or a path served by this app (e.g. /uploads/abc.png). */
export const fileUrl = z
  .string()
  .trim()
  .max(2048)
  .refine((value) => /^https?:\/\//i.test(value) || /^\/uploads\/[\w.-]+$/.test(value), 'Invalid URL');
