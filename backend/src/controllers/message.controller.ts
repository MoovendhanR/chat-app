import type { Request, Response } from 'express';
import { currentUser } from '../middleware/protectRoute.js';
import type { ListMessagesQuery, SendMessageInput } from '../schemas/conversation.schemas.js';
import { broadcastConversation, requireMembership } from '../services/conversation.service.js';
import { createMessage, listMessages, markConversationRead } from '../services/message.service.js';

export async function list(req: Request, res: Response) {
  const myId = String(currentUser(req)._id);
  const { id } = req.params as { id: string };
  const { before, limit } = req.query as unknown as ListMessagesQuery;

  await requireMembership(id, myId);
  res.json(await listMessages(id, before ? new Date(before) : undefined, limit));
}

export async function send(req: Request, res: Response) {
  const me = currentUser(req);
  const myId = String(me._id);
  const { id } = req.params as { id: string };
  const { text, attachments } = req.body as SendMessageInput;

  await requireMembership(id, myId);
  const message = await createMessage({ conversationId: id, sender: me, text, attachments });
  // Refresh every participant's conversation list (lastMessage + their own unread count).
  await broadcastConversation(id, myId);
  res.status(201).json(message);
}

export async function markRead(req: Request, res: Response) {
  const myId = String(currentUser(req)._id);
  const { id } = req.params as { id: string };

  await requireMembership(id, myId);
  await markConversationRead(id, myId);
  res.status(204).end();
}
