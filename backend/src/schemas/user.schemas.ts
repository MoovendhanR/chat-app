import { z } from 'zod';
import { fileUrl } from './common.schemas.js';

export const updateMeSchema = z.object({
  fullName: z.string().trim().min(1).max(50).optional(),
  // An empty string (or null) clears the field.
  bio: z.string().trim().max(160).nullable().optional(),
  avatarUrl: z.union([z.literal(''), fileUrl]).nullable().optional(),
});

export const searchUsersSchema = z.object({
  search: z.string().trim().max(50).optional().default(''),
});

export type UpdateMeInput = z.infer<typeof updateMeSchema>;
export type SearchUsersQuery = z.infer<typeof searchUsersSchema>;
