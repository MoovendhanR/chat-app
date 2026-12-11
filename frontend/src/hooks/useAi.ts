import { useMutation, useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/queryKeys';

export function useAiStatus() {
  const { data } = useQuery({
    queryKey: qk.aiStatus,
    queryFn: api.aiStatus,
    staleTime: 5 * 60_000,
    retry: false,
  });
  return data?.enabled === true;
}

export const useSmartReplies = () =>
  useMutation({ mutationFn: (conversationId: string) => api.smartReplies(conversationId) });

export const useSummary = () => useMutation({ mutationFn: (conversationId: string) => api.summary(conversationId) });
