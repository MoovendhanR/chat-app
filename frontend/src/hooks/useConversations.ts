import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/queryKeys';
import { removeConversation, upsertConversation, patchConversation } from '@/lib/cache';
import { sortConversations } from '@/lib/format';

export function useConversations() {
  return useQuery({
    queryKey: qk.conversations,
    queryFn: async () => sortConversations(await api.conversations()),
    staleTime: 30_000,
  });
}

export function useConversation(id: string | undefined) {
  const query = useConversations();
  return { ...query, conversation: id ? query.data?.find((c) => c._id === id) : undefined };
}

export function useOpenDirect() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => api.openDirect(userId),
    onSuccess: (c) => upsertConversation(qc, c),
  });
}

export function useCreateGroup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ name, memberIds }: { name: string; memberIds: string[] }) => api.createGroup(name, memberIds),
    onSuccess: (c) => upsertConversation(qc, c),
  });
}

export function useRenameGroup(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => api.renameGroup(id, name),
    onSuccess: (c) => upsertConversation(qc, c),
  });
}

export function useAddMembers(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (userIds: string[]) => api.addMembers(id, userIds),
    onSuccess: (c) => upsertConversation(qc, c),
  });
}

export function useRemoveMember(id: string, meId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => api.removeMember(id, userId),
    onSuccess: (result, userId) => {
      if (userId === meId || !result) removeConversation(qc, id);
      else upsertConversation(qc, result);
    },
  });
}

export function useMarkRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.markRead(id),
    onMutate: (id) => patchConversation(qc, id, (c) => ({ ...c, unreadCount: 0 })),
  });
}
