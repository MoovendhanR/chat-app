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

export type CallHistoryEntry = {
  id: string;
  conversationId: string;
  peer: PublicUser;
  direction: 'incoming' | 'outgoing';
  status: 'completed' | 'missed' | 'declined';
  duration?: string;
  kind: 'audio' | 'video';
  createdAt: string;
};

export type CallHistoryPage = { calls: CallHistoryEntry[]; nextCursor: string | null };

export type VoiceCallErrorCode =
  | 'INVALID_REQUEST'
  | 'NOT_FOUND'
  | 'FORBIDDEN'
  | 'NOT_DIRECT'
  | 'OFFLINE'
  | 'BUSY'
  | 'INVALID_STATE'
  | 'SERVER_ERROR';

export type VoiceCallActionResult = { ok: true } | { ok: false; code: VoiceCallErrorCode };
export type VoiceCallStartResult =
  | { ok: true; callId: string; peer: PublicUser }
  | { ok: false; code: VoiceCallErrorCode };
export type VoiceCallEndReason =
  | 'rejected'
  | 'cancelled'
  | 'no-answer'
  | 'ended'
  | 'disconnected'
  | 'answered-elsewhere';

export type VoiceCallDescription = { type: 'offer' | 'answer'; sdp: string };
export type VoiceCallKind = 'audio' | 'video';
export type VoiceIceCandidate = {
  candidate: string;
  sdpMid?: string | null;
  sdpMLineIndex?: number | null;
  usernameFragment?: string;
};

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
  'voice:incoming': (p: { callId: string; conversationId: string; caller: PublicUser; kind: VoiceCallKind }) => void;
  'voice:accepted': (p: { callId: string }) => void;
  'voice:offer': (p: { callId: string; description: VoiceCallDescription }) => void;
  'voice:answer': (p: { callId: string; description: VoiceCallDescription }) => void;
  'voice:ice': (p: { callId: string; candidate: VoiceIceCandidate }) => void;
  'voice:ended': (p: { callId: string; reason: VoiceCallEndReason }) => void;
  'voice:error': (p: { callId?: string; code: VoiceCallErrorCode }) => void;
};

export type ClientToServerEvents = {
  typing: (p: { conversationId: string; isTyping: boolean }) => void;
  'voice:call:start': (p: { conversationId: string; kind: VoiceCallKind }, ack: (result: VoiceCallStartResult) => void) => void;
  'voice:call:accept': (p: { callId: string }, ack: (result: VoiceCallActionResult) => void) => void;
  'voice:call:active': (p: { callId: string }, ack: (result: VoiceCallActionResult) => void) => void;
  'voice:call:reject': (p: { callId: string }, ack: (result: VoiceCallActionResult) => void) => void;
  'voice:call:cancel': (p: { callId: string }, ack: (result: VoiceCallActionResult) => void) => void;
  'voice:call:hangup': (p: { callId: string }, ack: (result: VoiceCallActionResult) => void) => void;
  'voice:offer': (p: { callId: string; description: VoiceCallDescription }) => void;
  'voice:answer': (p: { callId: string; description: VoiceCallDescription }) => void;
  'voice:ice': (p: { callId: string; candidate: VoiceIceCandidate }) => void;
};
