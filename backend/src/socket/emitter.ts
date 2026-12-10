import type { Server } from 'socket.io';
import type { ConversationDTO, MessageDTO } from '../types/api.js';

/**
 * Thin facade the REST layer uses to push real-time events. Every function is a
 * no-op until the Socket.IO server is attached, so the Express app works (and is
 * testable) without sockets.
 */
let io: Server | null = null;

export const userRoom = (userId: string) => `user:${userId}`;
export const conversationRoom = (conversationId: string) => `conv:${conversationId}`;

export function attachIo(server: Server | null): void {
  io = server;
}

/** Joins every connected socket of these users to the conversation room. */
export function joinUsersToConversation(userIds: string[], conversationId: string): void {
  if (!io || userIds.length === 0) return;
  io.in(userIds.map(userRoom)).socketsJoin(conversationRoom(conversationId));
}

/** Removes the user's sockets from the room and tells their tabs the chat is gone. */
export function removeUserFromConversation(userId: string, conversationId: string): void {
  if (!io) return;
  io.in(userRoom(userId)).socketsLeave(conversationRoom(conversationId));
  io.to(userRoom(userId)).emit('conversation:removed', { conversationId });
}

export function emitNewMessage(message: MessageDTO): void {
  io?.to(conversationRoom(message.conversationId)).emit('message:new', { message });
}

export function emitConversationUpsert(userId: string, conversation: ConversationDTO): void {
  io?.to(userRoom(userId)).emit('conversation:upsert', { conversation });
}

export function emitMessagesRead(conversationId: string, userId: string, readAt: Date): void {
  io?.to(conversationRoom(conversationId)).emit('message:read', {
    conversationId,
    userId,
    readAt: readAt.toISOString(),
  });
}
