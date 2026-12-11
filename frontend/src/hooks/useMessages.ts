import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { api } from '@/lib/api';
import { qk } from '@/lib/queryKeys';
import { MESSAGES_PAGE_SIZE } from '@/lib/constants';
import {
  addOptimisticMessage,
  bumpConversation,
  markOptimisticFailed,
  resolveOptimisticMessage,
} from '@/lib/cache';
import type { Attachment, ClientMessage, PublicUser } from '@/types';

export function useMessages(conversationId: string) {
  const query = useInfiniteQuery({
    queryKey: qk.messages(conversationId),
    queryFn: ({ pageParam }) => api.messages(conversationId, pageParam, MESSAGES_PAGE_SIZE),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    staleTime: Infinity, // kept fresh by the socket; refetched on reconnect
  });

  // pages[0] is the newest page; render oldest → newest.
  const messages = useMemo<ClientMessage[]>(
    () => (query.data ? [...query.data.pages].reverse().flatMap((p) => p.messages) : []),
    [query.data],
  );

  return { ...query, messages };
}

let tempCounter = 0;

export function useSendMessage(conversationId: string, me: PublicUser) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ text, attachments }: { text: string; attachments: Attachment[]; tempId: string }) =>
      api.sendMessage(conversationId, {
        ...(text ? { text } : {}),
        ...(attachments.length ? { attachments } : {}),
      }),
    onMutate: ({ text, attachments, tempId }) => {
      addOptimisticMessage(qc, {
        _id: tempId,
        conversationId,
        sender: me,
        text,
        attachments,
        readBy: [me._id],
        type: 'text',
        createdAt: new Date().toISOString(),
        pending: true,
      });
    },
    onSuccess: (message, { tempId }) => {
      resolveOptimisticMessage(qc, tempId, message);
      if (!bumpConversation(qc, message, { incrementUnread: false })) {
        void qc.invalidateQueries({ queryKey: qk.conversations });
      }
    },
    onError: (_e, { tempId }) => markOptimisticFailed(qc, conversationId, tempId),
  });
}

export const newTempId = () => `temp-${Date.now()}-${++tempCounter}`;
