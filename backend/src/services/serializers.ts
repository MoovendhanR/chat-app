import type { Types } from 'mongoose';
import type { Attachment, ConversationDTO, MessageDTO, PublicUser } from '../types/api.js';

type IdLike = Types.ObjectId | string;

export type UserShape = {
  _id: IdLike;
  fullName: string;
  username: string;
  avatarUrl?: string | null;
  bio?: string | null;
  lastSeen?: Date | null;
  createdAt?: Date | null;
};

export type MessageShape = {
  _id: IdLike;
  conversationId: IdLike;
  sender: UserShape | null;
  text?: string | null;
  attachments?: Attachment[] | null;
  readBy?: IdLike[] | null;
  type?: 'text' | 'system' | null;
  createdAt: Date;
};

export type ConversationShape = {
  _id: IdLike;
  type: 'direct' | 'group';
  name?: string | null;
  participants: (UserShape | null)[];
  admins?: IdLike[] | null;
  lastMessage?: MessageShape | null;
  updatedAt: Date;
};

const DELETED_USER: PublicUser = {
  _id: '',
  fullName: 'Deleted user',
  username: 'deleted',
  lastSeen: new Date(0).toISOString(),
};

export function toPublicUser(user: UserShape | null | undefined): PublicUser {
  if (!user) return DELETED_USER;
  const result: PublicUser = {
    _id: String(user._id),
    fullName: user.fullName,
    username: user.username,
    lastSeen: (user.lastSeen ?? user.createdAt ?? new Date(0)).toISOString(),
  };
  if (user.avatarUrl) result.avatarUrl = user.avatarUrl;
  if (user.bio) result.bio = user.bio;
  return result;
}

export function toMessageDTO(message: MessageShape): MessageDTO {
  return {
    _id: String(message._id),
    conversationId: String(message.conversationId),
    sender: toPublicUser(message.sender),
    text: message.text ?? '',
    attachments: (message.attachments ?? []).map(({ url, name, mimeType, size }) => ({ url, name, mimeType, size })),
    readBy: (message.readBy ?? []).map(String),
    type: message.type ?? 'text',
    createdAt: message.createdAt.toISOString(),
  };
}

export function toConversationDTO(conversation: ConversationShape, unreadCount: number): ConversationDTO {
  const result: ConversationDTO = {
    _id: String(conversation._id),
    type: conversation.type,
    participants: conversation.participants.filter((p): p is UserShape => p !== null).map(toPublicUser),
    admins: (conversation.admins ?? []).map(String),
    unreadCount,
    updatedAt: conversation.updatedAt.toISOString(),
  };
  if (conversation.name) result.name = conversation.name;
  if (conversation.lastMessage) result.lastMessage = toMessageDTO(conversation.lastMessage);
  return result;
}
