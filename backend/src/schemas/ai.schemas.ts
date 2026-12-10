import { z } from 'zod';
import { objectId } from './common.schemas.js';

export const aiConversationSchema = z.object({ conversationId: objectId });

export type AiConversationInput = z.infer<typeof aiConversationSchema>;
