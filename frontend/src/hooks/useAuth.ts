import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { api, isApiError } from '@/lib/api';
import { qk } from '@/lib/queryKeys';
import { disconnectSocket } from '@/lib/socket';
import { useRealtimeStore } from '@/stores/realtime';
import type { LoginBody, PublicUser, SignupBody } from '@/types';

/** Current user; `null` when signed out (401), undefined while loading. */
export function useMe() {
  return useQuery<PublicUser | null>({
    queryKey: qk.me,
    queryFn: async () => {
      try {
        return await api.me();
      } catch (e) {
        if (isApiError(e) && e.status === 401) return null;
        throw e;
      }
    },
    staleTime: Infinity,
    retry: (count, e) => !(isApiError(e) && e.status < 500) && count < 2,
  });
}

/** Signed-in user; only call below <ProtectedRoute>. */
export function useCurrentUser(): PublicUser {
  const { data } = useMe();
  if (!data) throw new Error('useCurrentUser called outside an authenticated route');
  return data;
}

export function useLogin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: LoginBody) => api.login(body),
    onSuccess: (user) => qc.setQueryData(qk.me, user),
  });
}

export function useSignup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: SignupBody) => api.signup(body),
    onSuccess: (user) => qc.setQueryData(qk.me, user),
  });
}

export function useLogout() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  return useMutation({
    mutationFn: () => api.logout(),
    onSettled: (_data, error) => {
      if (error && !(isApiError(error) && error.status === 401)) {
        toast.error('Could not reach the server — you were signed out locally.');
      }
      disconnectSocket();
      useRealtimeStore.getState().reset();
      qc.clear();
      qc.setQueryData(qk.me, null);
      navigate('/login', { replace: true });
    },
  });
}
