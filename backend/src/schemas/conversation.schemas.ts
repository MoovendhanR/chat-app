import { z } from 'zod';
import { MAX_MESSAGE_LENGTH } from '../models/message.model.js';
import { fileUrl, objectId } from './common.schemas.js';

const groupName = z.string().trim().min(1, 'Group name is required').max(60);

export const directConversationSchema = z.object({ userId: objectId });

export const groupConversationSchema = z.object({
  name: groupName,
  memberIds: z.array(objectId).min(2, 'A group needs at least 2 other members').max(100),
});

export const renameConversationSchema = z.object({ name: groupName });

export const addMembersSchema = z.object({
  userIds: z.array(objectId).min(1, 'Select at least one user').max(100),
});

export const memberParams = z.object({ id: objectId, userId: objectId });

export const listMessagesSchema = z.object({
  before: z.iso.datetime({ offset: true, error: 'before must be an ISO date' }).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(30),
});

export const listCallsSchema = z.object({
  before: z.iso.datetime({ offset: true, error: 'before must be an ISO date' }).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(30),
  search: z.string().trim().max(100).default(''),
});

const attachmentSchema = z.object({
  url: fileUrl,
  name: z.string().trim().min(1).max(255),
  mimeType: z.string().trim().min(1).max(127),
  size: z.number().int().nonnegative(),
});

export const sendMessageSchema = z
  .object({
    text: z.string().trim().max(MAX_MESSAGE_LENGTH).optional().default(''),
    attachments: z.array(attachmentSchema).max(10).optional().default([]),
  })
  .refine((data) => data.text.length > 0 || data.attachments.length > 0, {
    error: 'A message needs text or at least one attachment',
    path: ['text'],
  });

export type GroupConversationInput = z.infer<typeof groupConversationSchema>;
export type ListMessagesQuery = z.infer<typeof listMessagesSchema>;
export type ListCallsQuery = z.infer<typeof listCallsSchema>;
export type SendMessageInput = z.infer<typeof sendMessageSchema>;
