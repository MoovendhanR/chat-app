import { Types } from 'mongoose';
import { Conversation } from '../models/conversation.model.js';
import { Message } from '../models/message.model.js';
import { PUBLIC_USER_FIELDS } from '../models/user.model.js';
import { emitConversationUpsert } from '../socket/emitter.js';
import type { ConversationDTO } from '../types/api.js';
import { HttpError } from '../utils/HttpError.js';
import { toConversationDTO, type ConversationShape } from './serializers.js';

const CONVERSATION_POPULATE = [
  { path: 'participants', select: PUBLIC_USER_FIELDS },
  { path: 'lastMessage', populate: { path: 'sender', select: PUBLIC_USER_FIELDS } },
];

/** Loads a conversation document, throwing 404 if missing and 403 if the user is not a participant. */
export async function requireMembership(conversationId: string, userId: string) {
  const conversation = await Conversation.findById(conversationId);
  if (!conversation) throw HttpError.notFound('Conversation not found');
  if (!conversation.participants.some((id) => id.equals(userId))) {
    throw HttpError.forbidden('You are not a member of this conversation', 'NOT_A_MEMBER');
  }
  return conversation;
}

/** Unread = messages not sent by the user whose readBy does not contain the user. */
export function unreadFilter(conversationId: Types.ObjectId | string, userId: string) {
  return { conversationId, sender: { $ne: userId }, readBy: { $ne: userId } };
}

async function countUnreadByConversation(
  conversationIds: Types.ObjectId[],
  userId: string,
): Promise<Map<string, number>> {
  if (conversationIds.length === 0) return new Map();
  const uid = new Types.ObjectId(userId);
  // Aggregations skip Mongoose casting, so ids must already be ObjectIds here.
  const rows = await Message.aggregate<{ _id: Types.ObjectId; count: number }>([
    { $match: { conversationId: { $in: conversationIds }, sender: { $ne: uid }, readBy: { $ne: uid } } },
    { $group: { _id: '$conversationId', count: { $sum: 1 } } },
  ]);
  return new Map(rows.map((row) => [String(row._id), row.count]));
}

async function loadPopulated(conversationId: Types.ObjectId | string) {
  return Conversation.findById(conversationId)
    .populate(CONVERSATION_POPULATE)
    .lean<ConversationShape & { participants: ({ _id: Types.ObjectId } | null)[] }>();
}

export async function listConversations(userId: string): Promise<ConversationDTO[]> {
  const conversations = await Conversation.find({ participants: userId })
    .sort({ updatedAt: -1 })
    .populate(CONVERSATION_POPULATE)
    .lean<(ConversationShape & { _id: Types.ObjectId })[]>();
  const unread = await countUnreadByConversation(
    conversations.map((c) => c._id),
    userId,
  );
  return conversations.map((c) => toConversationDTO(c, unread.get(String(c._id)) ?? 0));
}

/** The conversation as seen by one user, without emitting anything. */
export async function getConversation(conversationId: Types.ObjectId | string, viewerId: string): Promise<ConversationDTO> {
  const conversation = await loadPopulated(conversationId);
  if (!conversation) throw HttpError.notFound('Conversation not found');
  const unread = await Message.countDocuments(unreadFilter(conversation._id as Types.ObjectId, viewerId));
  return toConversationDTO(conversation, unread);
}

/**
 * Pushes `conversation:upsert` to every participant, each with their own unread
 * count, and returns the DTO as seen by `viewerId` (null if they are not a member).
 */
export async function broadcastConversation(
  conversationId: Types.ObjectId | string,
  viewerId: string,
): Promise<ConversationDTO | null> {
  const conversation = await loadPopulated(conversationId);
  if (!conversation) return null;

  const participantIds = conversation.participants
    .filter((p): p is { _id: Types.ObjectId } & NonNullable<typeof p> => p !== null)
    .map((p) => String(p._id));
  const counts = await Promise.all(
    participantIds.map((id) => Message.countDocuments(unreadFilter(conversation._id as Types.ObjectId, id))),
  );

  let viewerDTO: ConversationDTO | null = null;
  participantIds.forEach((id, index) => {
    const dto = toConversationDTO(conversation, counts[index] ?? 0);
    emitConversationUpsert(id, dto);
    if (id === viewerId) viewerDTO = dto;
  });
  return viewerDTO;
}

/** Same as broadcastConversation, but the viewer must be a participant. */
export async function broadcastConversationFor(
  conversationId: Types.ObjectId | string,
  viewerId: string,
): Promise<ConversationDTO> {
  const dto = await broadcastConversation(conversationId, viewerId);
  if (!dto) throw HttpError.notFound('Conversation not found');
  return dto;
}
