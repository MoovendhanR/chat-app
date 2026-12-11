import { useNavigate } from 'react-router-dom';
import { SearchX } from 'lucide-react';
import toast from 'react-hot-toast';
import { errorMessage } from '@/lib/api';
import { useUserSearch } from '@/hooks/useUserSearch';
import { useOpenDirect } from '@/hooks/useConversations';
import { useRealtimeStore } from '@/stores/realtime';
import { Avatar, EmptyState, Skeleton, Spinner } from '@/components/ui';

export function UserSearchResults({ search, onDone }: { search: string; onDone: () => void }) {
  const navigate = useNavigate();
  const openDirect = useOpenDirect();
  const online = useRealtimeStore((s) => s.online);
  const { data, isPending, isError, error, term } = useUserSearch(search);

  const start = (userId: string) =>
    openDirect.mutate(userId, {
      onSuccess: (c) => {
        onDone();
        navigate(`/c/${c._id}`);
      },
      onError: (e) => toast.error(errorMessage(e, 'Could not start the chat')),
    });

  if (!term || (isPending && !data)) {
    return (
      <div className="space-y-1 px-3" aria-busy="true">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="flex items-center gap-3 p-2">
            <Skeleton className="h-10 w-10 rounded-full" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-3 w-1/2" />
              <Skeleton className="h-3 w-1/3" />
            </div>
          </div>
        ))}
      </div>
    );
  }
  if (isError) return <p className="px-5 py-4 text-sm text-danger">{errorMessage(error)}</p>;
  if (!data || data.length === 0) {
    return <EmptyState icon={<SearchX className="h-6 w-6" />} title="No people found" description={`Nobody matches “${term}”.`} />;
  }

  return (
    <div className="px-2">
      <p className="px-3 pb-1 text-xs font-semibold uppercase tracking-wide text-muted">People</p>
      <ul aria-label="Search results">
        {data.map((u) => (
          <li key={u._id}>
            <button
              type="button"
              onClick={() => start(u._id)}
              disabled={openDirect.isPending}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-60"
            >
              <Avatar name={u.fullName} src={u.avatarUrl} online={online.has(u._id)} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{u.fullName}</span>
                <span className="block truncate text-xs text-muted">@{u.username}</span>
              </span>
              {openDirect.isPending && openDirect.variables === u._id ? (
                <Spinner className="text-muted" label="Opening chat" />
              ) : (
                <span className="text-xs font-medium text-accent">Message</span>
              )}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
