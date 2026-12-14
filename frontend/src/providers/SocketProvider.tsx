import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { getSocket, disconnectSocket, type RelaySocket } from '@/lib/socket';
import { SocketContext } from './socketContext';
import { VoiceCallProvider } from './VoiceCallProvider';
import { qk } from '@/lib/queryKeys';
import {
  appendMessage,
  applyReadReceipt,
  bumpConversation,
  hasMessage,
  patchConversation,
  removeConversation,
  upsertConversation,
} from '@/lib/cache';
import { useRealtimeStore } from '@/stores/realtime';
import { useCurrentUser } from '@/hooks/useAuth';
import { getConversationTitle } from '@/lib/format';
import { api } from '@/lib/api';
import type { Conversation } from '@/types';


/** True when the user can actually see the conversation (tab visible + conversation open). */
const isViewing = (conversationId: string) =>
  useRealtimeStore.getState().activeConversationId === conversationId && document.visibilityState === 'visible';

export function SocketProvider({ children }: { children: ReactNode }) {
  const me = useCurrentUser();
  const qc = useQueryClient();
  const navigate = useNavigate();
  // useNavigate's identity changes with the location; keep it out of the effect deps.
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;
  const [socket, setSocket] = useState<RelaySocket | null>(null);

  useEffect(() => {
    const s = getSocket();
    const store = useRealtimeStore.getState();
    let hasConnectedBefore = false;

    s.on('connect', () => {
      store.setStatus('connected');
      if (hasConnectedBefore) {
        // We may have missed events while offline: resync server state.
        void qc.invalidateQueries({ queryKey: qk.conversations });
        void qc.invalidateQueries({ queryKey: ['messages'] });
      }
      hasConnectedBefore = true;
    });
    s.on('disconnect', (reason) => {
      // "io client disconnect" is our own logout/unmount; anything else will auto-reconnect.
      store.setStatus(reason === 'io client disconnect' ? 'idle' : 'reconnecting');
    });
    s.on('connect_error', () => store.setStatus(hasConnectedBefore ? 'reconnecting' : 'connecting'));

    s.on('presence:snapshot', ({ onlineUserIds }) => store.setSnapshot(onlineUserIds));
    s.on('presence:update', ({ userId, online, lastSeen }) => store.setPresence(userId, online, lastSeen));

    s.on('message:new', ({ message }) => {
      const cid = message.conversationId;
      const isMine = message.sender._id === me._id;
      const duplicate = hasMessage(qc, cid, message._id);
      const viewing = isViewing(cid);

      appendMessage(qc, message, me._id);
      if (!duplicate) {
        const found = bumpConversation(qc, message, { incrementUnread: !isMine && !viewing });
        if (!found) void qc.invalidateQueries({ queryKey: qk.conversations });
      }
      // The sender has obviously stopped typing.
      store.setTyping(cid, message.sender._id, false);

      if (!isMine && viewing) {
        api.markRead(cid).catch(() => undefined);
        patchConversation(qc, cid, (c) => ({ ...c, unreadCount: 0 }));
      }
    });

    s.on('conversation:upsert', ({ conversation }) => {
      const viewing = isViewing(conversation._id);
      upsertConversation(qc, viewing ? { ...conversation, unreadCount: 0 } : conversation);
    });

    s.on('conversation:removed', ({ conversationId }) => {
      const list = qc.getQueryData<Conversation[]>(qk.conversations);
      const removed = list?.find((c) => c._id === conversationId);
      removeConversation(qc, conversationId);
      if (useRealtimeStore.getState().activeConversationId === conversationId) {
        const title = removed ? getConversationTitle(removed, me._id) : 'this conversation';
        toast(`You're no longer a member of ${title}.`, { icon: '👋' });
        navigateRef.current('/', { replace: true });
      }
    });

    s.on('message:read', ({ conversationId, userId, readAt }) => {
      applyReadReceipt(qc, conversationId, userId, readAt);
      if (userId === me._id) patchConversation(qc, conversationId, (c) => ({ ...c, unreadCount: 0 }));
    });

    s.on('typing', ({ conversationId, userId, isTyping }) => {
      if (userId !== me._id) store.setTyping(conversationId, userId, isTyping);
    });

    store.setStatus('connecting');
    s.connect();
    setSocket(s);

    return () => {
      disconnectSocket();
      useRealtimeStore.getState().reset();
      setSocket(null);
    };
  }, [me._id, qc]);

  return (
    <SocketContext.Provider value={socket}>
      <VoiceCallProvider>{children}</VoiceCallProvider>
    </SocketContext.Provider>
  );
}
