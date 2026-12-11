import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/queryKeys';
import { useDebounce } from './useDebounce';

/** Debounced GET /users?search= (empty term → disabled). */
export function useUserSearch(search: string) {
  const term = useDebounce(search.trim(), 300);
  const query = useQuery({
    queryKey: qk.users(term),
    queryFn: ({ signal }) => api.searchUsers(term, signal),
    enabled: term.length > 0,
    staleTime: 30_000,
    placeholderData: (prev) => prev,
  });
  return { ...query, term, isDebouncing: term !== search.trim() };
}
