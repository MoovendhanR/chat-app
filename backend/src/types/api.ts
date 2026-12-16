// JSON shapes returned by the API (see docs/ARCHITECTURE.md).

export type PublicUser = {
  _id: string;
  fullName: string;
  username: string;
  avatarUrl?: string;
  bio?: string;
  lastSeen: string;
};

export type Attachment = { url: string; name: string; mimeType: string; size: number };

export type MessageDTO = {
  _id: string;
  conversationId: string;
  sender: PublicUser;
  text: string;
  attachments: Attachment[];
  readBy: string[];
  type: 'text' | 'system';
  createdAt: string;
};

export type CallHistoryDTO = {
  id: string;
  conversationId: string;
  peer: PublicUser;
  direction: 'incoming' | 'outgoing';
  status: 'completed' | 'missed' | 'declined';
  duration?: string;
  createdAt: string;
};

export type ConversationDTO = {
  _id: string;
  type: 'direct' | 'group';
  name?: string;
  participants: PublicUser[];
  admins: string[];
  lastMessage?: MessageDTO;
  unreadCount: number;
  updatedAt: string;
};

export type ApiErrorBody = { error: { code: string; message: string; details?: unknown } };
