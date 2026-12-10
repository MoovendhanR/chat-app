// Mirrors the JSON shapes in docs/ARCHITECTURE.md. Keep in sync with the backend contract.

export type PublicUser = {
  _id: string;
  fullName: string;
  username: string;
  avatarUrl?: string;
  bio?: string;
  lastSeen: string;
};

export type Attachment = { url: string; name: string; mimeType: string; size: number };

export type MessageType = 'text' | 'system';

export type Message = {
  _id: string;
  conversationId: string;
  sender: PublicUser;
  text: string;
  attachments: Attachment[];
  readBy: string[];
  type: MessageType;
  createdAt: string;
};

/** A message as held in the client cache: may be an optimistic placeholder. */
export type ClientMessage = Message & { pending?: boolean; failed?: boolean };

export type ConversationType = 'direct' | 'group';

export type Conversation = {
  _id: string;
  type: ConversationType;
  name?: string;
  participants: PublicUser[];
  admins: string[];
  lastMessage?: Message;
  unreadCount: number;
  updatedAt: string;
};

export type ApiErrorBody = { error: { code: string; message: string; details?: unknown } };

export type MessagesPage = { messages: ClientMessage[]; nextCursor: string | null };

// ---- Request bodies ----
export type LoginBody = { username: string; password: string };
export type SignupBody = { fullName: string; username: string; password: string; confirmPassword: string };
export type UpdateMeBody = { fullName?: string; bio?: string; avatarUrl?: string };
export type SendMessageBody = { text?: string; attachments?: Attachment[] };

// ---- Socket payloads ----
export type ServerToClientEvents = {
  'presence:snapshot': (p: { onlineUserIds: string[] }) => void;
  'presence:update': (p: { userId: string; online: boolean; lastSeen: string }) => void;
  'message:new': (p: { message: Message }) => void;
  'conversation:upsert': (p: { conversation: Conversation }) => void;
  'conversation:removed': (p: { conversationId: string }) => void;
  'message:read': (p: { conversationId: string; userId: string; readAt: string }) => void;
  typing: (p: { conversationId: string; userId: string; isTyping: boolean }) => void;
};

export type ClientToServerEvents = {
  typing: (p: { conversationId: string; isTyping: boolean }) => void;
};
