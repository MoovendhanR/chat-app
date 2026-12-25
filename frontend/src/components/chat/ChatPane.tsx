import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, MessageSquareOff } from 'lucide-react';
import toast from 'react-hot-toast';
import { useCurrentUser } from '@/hooks/useAuth';
import { useConversation, useMarkRead } from '@/hooks/useConversations';
import { newTempId, useSendMessage } from '@/hooks/useMessages';
import { useAiStatus } from '@/hooks/useAi';
import { removeMessage } from '@/lib/cache';
import { errorMessage } from '@/lib/api';
import { useRealtimeStore } from '@/stores/realtime';
import { Button, EmptyState, Skeleton } from '@/components/ui';
import { ChatHeader } from './ChatHeader';
import { MessageList } from './MessageList';
import { Composer, type ComposerHandle } from './Composer';
import { SmartReplies } from './SmartReplies';
import type { Attachment, ClientMessage } from '@/types';

export function ChatPane({ conversationId }: { conversationId: string }) {
  const me = useCurrentUser();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { conversation, isPending } = useConversation(conversationId);
  const markRead = useMarkRead();
  const send = useSendMessage(conversationId, me);
  const aiEnabled = useAiStatus();
  const composerRef = useRef<ComposerHandle>(null);
  const [draft, setDraft] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchMatchCount, setSearchMatchCount] = useState(0);
  const [searchMatchIndex, setSearchMatchIndex] = useState(0);

  const exists = !!conversation;
  const unread = conversation?.unreadCount ?? 0;

  // Track which conversation is open so socket handlers know whether to count unread.
  useEffect(() => {
    useRealtimeStore.getState().setActiveConversation(conversationId);
    return () => {
      if (useRealtimeStore.getState().activeConversationId === conversationId) {
        useRealtimeStore.getState().setActiveConversation(null);
      }
    };
  }, [conversationId]);

  // Mark read when opened, and whenever unread messages show up while the tab is visible.
  const markReadMutate = markRead.mutate;
  useEffect(() => {
    if (!exists) return;
    markReadMutate(conversationId);
  }, [exists, conversationId, markReadMutate]);

  useEffect(() => {
    if (!exists) return;
    const onVisible = () => {
      if (document.visibilityState === 'visible' && unread > 0) markReadMutate(conversationId);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [exists, unread, conversationId, markReadMutate]);

  const sendMessage = useCallback(
    (text: string, attachments: Attachment[]) => {
      send.mutate(
        { text, attachments, tempId: newTempId() },
        { onError: (e) => toast.error(errorMessage(e, 'Message not sent')) },
      );
    },
    [send],
  );

  const retry = useCallback(
    (m: ClientMessage) => {
      removeMessage(qc, conversationId, m._id);
      sendMessage(m.text, m.attachments);
    },
    [qc, conversationId, sendMessage],
  );
  const discard = useCallback((m: ClientMessage) => removeMessage(qc, conversationId, m._id), [qc, conversationId]);

  const fillDraft = useCallback((text: string) => {
    setDraft(text);
    composerRef.current?.focus();
  }, []);

  const updateSearchQuery = useCallback((query: string) => {
    setSearchQuery(query);
    setSearchMatchIndex(0);
  }, []);

  if (isPending) {
    return (
      <div className="flex flex-1 flex-col">
        <div className="flex h-16 items-center gap-3 border-b border-border px-4">
          <Skeleton className="h-10 w-10 rounded-full" />
          <Skeleton className="h-4 w-40" />
        </div>
        <div className="flex-1" />
      </div>
    );
  }

  if (!conversation) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <EmptyState
          icon={<MessageSquareOff className="h-6 w-6" />}
          title="Conversation not found"
          description="It may have been removed, or you're no longer a member."
          action={
            <Button variant="outline" onClick={() => navigate('/')} leftIcon={<ArrowLeft className="h-4 w-4" />}>
              Back to chats
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <section className="flex min-w-0 flex-1 flex-col bg-bg" aria-label="Conversation">
      <ChatHeader
        conversation={conversation}
        aiEnabled={aiEnabled}
        searchQuery={searchQuery}
        searchMatchCount={searchMatchCount}
        searchMatchIndex={searchMatchIndex}
        onSearchQuery={updateSearchQuery}
        onSearchMatchIndex={setSearchMatchIndex}
      />
      <MessageList
        conversation={conversation}
        searchQuery={searchQuery}
        searchMatchIndex={searchMatchIndex}
        onSearchMatchCount={setSearchMatchCount}
        onRetry={retry}
        onDiscard={discard}
      />
      <div className="border-t border-border bg-surface/80 backdrop-blur">
        {aiEnabled && <SmartReplies conversationId={conversationId} onPick={fillDraft} />}
        <Composer
          ref={composerRef}
          conversationId={conversationId}
          value={draft}
          onChange={setDraft}
          onSend={sendMessage}
          sending={send.isPending}
        />
      </div>
    </section>
  );
}
