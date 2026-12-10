import type { Types } from 'mongoose';
import { Conversation } from '../models/conversation.model.js';
import { Message } from '../models/message.model.js';
import { PUBLIC_USER_FIELDS } from '../models/user.model.js';
import { emitMessagesRead, emitNewMessage } from '../socket/emitter.js';
import type { Attachment, MessageDTO } from '../types/api.js';
import { unreadFilter } from './conversation.service.js';
import { toMessageDTO, type MessageShape, type UserShape } from './serializers.js';

type CreateMessageInput = {
  conversationId: Types.ObjectId | string;
  sender: UserShape;
  text?: string;
  attachments?: Attachment[];
  type?: 'text' | 'system';
};

/**
 * Stores a message, makes it the conversation's lastMessage (which also bumps
 * updatedAt) and emits `message:new` to the conversation room.
 */
export async function createMessage(input: CreateMessageInput): Promise<MessageDTO> {
  const message = await Message.create({
    conversationId: input.conversationId,
    sender: input.sender._id,
    text: input.text ?? '',
    attachments: input.attachments ?? [],
    type: input.type ?? 'text',
    readBy: [],
  });
  await Conversation.updateOne({ _id: input.conversationId }, { $set: { lastMessage: message._id } });

  const dto = toMessageDTO({ ...(message.toObject() as unknown as MessageShape), sender: input.sender });
  emitNewMessage(dto);
  return dto;
}

export function createSystemMessage(conversationId: Types.ObjectId | string, actor: UserShape, text: string) {
  return createMessage({ conversationId, sender: actor, text, type: 'system' });
}

/** A page of messages older than `before`, returned oldest → newest. */
export async function listMessages(conversationId: string, before: Date | undefined, limit: number) {
  const filter: Record<string, unknown> = { conversationId };
  if (before) filter.createdAt = { $lt: before };

  const docs = await Message.find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit + 1)
    .populate({ path: 'sender', select: PUBLIC_USER_FIELDS })
    .lean<MessageShape[]>();

  const hasMore = docs.length > limit;
  const page = hasMore ? docs.slice(0, limit) : docs;
  const oldest = page[page.length - 1];
  return {
    messages: page.reverse().map(toMessageDTO),
    nextCursor: hasMore && oldest ? oldest.createdAt.toISOString() : null,
  };
}

/** Marks every unread message as read by the user; emits `message:read` if anything changed. */
export async function markConversationRead(conversationId: string, userId: string): Promise<void> {
  const result = await Message.updateMany(unreadFilter(conversationId, userId), {
    $addToSet: { readBy: userId },
  });
  if (result.modifiedCount > 0) emitMessagesRead(conversationId, userId, new Date());
}
