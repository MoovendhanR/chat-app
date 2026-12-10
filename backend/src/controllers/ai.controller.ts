import type { Request, RequestHandler, Response } from 'express';
import { AI_CONTEXT_MESSAGES, generateSmartReplies, generateSummary, isAiEnabled } from '../lib/ai.js';
import { currentUser } from '../middleware/protectRoute.js';
import type { AiConversationInput } from '../schemas/ai.schemas.js';
import { requireMembership } from '../services/conversation.service.js';
import { listMessages } from '../services/message.service.js';
import { HttpError } from '../utils/HttpError.js';

export const requireAi: RequestHandler = (_req, _res, next) => {
  if (!isAiEnabled()) {
    next(new HttpError(503, 'AI_DISABLED', 'AI features are not configured on this server'));
    return;
  }
  next();
};

async function recentMessages(req: Request) {
  const myId = String(currentUser(req)._id);
  const { conversationId } = req.body as AiConversationInput;
  await requireMembership(conversationId, myId);
  const { messages } = await listMessages(conversationId, undefined, AI_CONTEXT_MESSAGES);
  return messages;
}

/** Model/network failures become a 502 instead of a generic 500. */
async function callModel<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    console.error('AI request failed:', error);
    throw new HttpError(502, 'AI_ERROR', 'The AI service could not complete the request');
  }
}

export function status(_req: Request, res: Response) {
  res.json({ enabled: isAiEnabled() });
}

export async function smartReplies(req: Request, res: Response) {
  const messages = await recentMessages(req);
  const suggestions = await callModel(() => generateSmartReplies(messages, currentUser(req).fullName));
  res.json({ suggestions });
}

export async function summary(req: Request, res: Response) {
  const messages = await recentMessages(req);
  res.json({ summary: await callModel(() => generateSummary(messages)) });
}
