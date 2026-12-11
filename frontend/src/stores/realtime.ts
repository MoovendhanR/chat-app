import { create } from 'zustand';
import { TYPING_EXPIRE_MS } from '@/lib/constants';

type ConnectionStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting';

type RealtimeState = {
  status: ConnectionStatus;
  online: Set<string>;
  /** lastSeen values from presence:update, newer than what the REST payloads carry. */
  lastSeen: Record<string, string>;
  /** conversationId → userIds currently typing. */
  typing: Record<string, string[]>;
  activeConversationId: string | null;

  setStatus: (s: ConnectionStatus) => void;
  setSnapshot: (ids: string[]) => void;
  setPresence: (userId: string, online: boolean, lastSeen: string) => void;
  setTyping: (conversationId: string, userId: string, isTyping: boolean) => void;
  clearTypingUser: (conversationId: string, userId: string) => void;
  setActiveConversation: (id: string | null) => void;
  reset: () => void;
};

const typingTimers = new Map<string, ReturnType<typeof setTimeout>>();

export const useRealtimeStore = create<RealtimeState>((set, get) => ({
  status: 'idle',
  online: new Set(),
  lastSeen: {},
  typing: {},
  activeConversationId: null,

  setStatus: (status) => set({ status }),
  setSnapshot: (ids) => set({ online: new Set(ids) }),
  setPresence: (userId, online, lastSeen) =>
    set((s) => {
      const next = new Set(s.online);
      if (online) next.add(userId);
      else next.delete(userId);
      return { online: next, lastSeen: { ...s.lastSeen, [userId]: lastSeen } };
    }),
  setTyping: (conversationId, userId, isTyping) => {
    const key = `${conversationId}:${userId}`;
    const existing = typingTimers.get(key);
    if (existing) clearTimeout(existing);
    typingTimers.delete(key);

    if (isTyping) {
      typingTimers.set(
        key,
        setTimeout(() => get().clearTypingUser(conversationId, userId), TYPING_EXPIRE_MS),
      );
      set((s) => {
        const current = s.typing[conversationId] ?? [];
        if (current.includes(userId)) return s;
        return { typing: { ...s.typing, [conversationId]: [...current, userId] } };
      });
    } else {
      get().clearTypingUser(conversationId, userId);
    }
  },
  clearTypingUser: (conversationId, userId) =>
    set((s) => {
      const current = s.typing[conversationId];
      if (!current?.includes(userId)) return s;
      return { typing: { ...s.typing, [conversationId]: current.filter((id) => id !== userId) } };
    }),
  setActiveConversation: (activeConversationId) => set({ activeConversationId }),
  reset: () => {
    typingTimers.forEach(clearTimeout);
    typingTimers.clear();
    set({ status: 'idle', online: new Set(), lastSeen: {}, typing: {}, activeConversationId: null });
  },
}));

const EMPTY: string[] = [];
export const useTypingUsers = (conversationId: string | undefined) =>
  useRealtimeStore((s) => (conversationId ? s.typing[conversationId] ?? EMPTY : EMPTY));
export const useIsOnline = (userId: string | undefined) =>
  useRealtimeStore((s) => (userId ? s.online.has(userId) : false));
