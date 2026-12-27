import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Search, SquarePen, X, WifiOff } from 'lucide-react';
import { ProfileHeader } from './ProfileHeader';
import { ConversationList } from './ConversationList';
import { UserSearchResults } from './UserSearchResults';
import { NewGroupModal } from './NewGroupModal';
import { Button, Input, Spinner } from '@/components/ui';
import { useRealtimeStore } from '@/stores/realtime';
import { useCurrentUser } from '@/hooks/useAuth';
import { readFavoriteIds, readPinnedIds, writePinnedIds, type ConversationFilter } from '@/lib/conversationFilters';
import { useConversations } from '@/hooks/useConversations';

const FAVORITES_STORAGE_PREFIX = 'relay-conversation-favorites:';
const PINNED_STORAGE_PREFIX = 'relay-conversation-pins:';

export function Sidebar({ activeId }: { activeId?: string }) {
  const [search, setSearch] = useState('');
  const [groupOpen, setGroupOpen] = useState(false);
  const [filter, setFilter] = useState<ConversationFilter>('all');
  const me = useCurrentUser();
  const favoritesKey = `${FAVORITES_STORAGE_PREFIX}${me._id}`;
  const pinnedKey = `${PINNED_STORAGE_PREFIX}${me._id}`;
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(() => readFavoriteIds(localStorage, favoritesKey));
  const [pinnedIds, setPinnedIds] = useState<Set<string>>(() => readPinnedIds(localStorage, pinnedKey));
  const status = useRealtimeStore((s) => s.status);
  const { data: conversations } = useConversations();
  const searching = search.trim().length > 0;
  const unreadCount = conversations?.reduce((total, conversation) => total + conversation.unreadCount, 0) ?? 0;

  useEffect(() => {
    try {
      localStorage.setItem(favoritesKey, JSON.stringify([...favoriteIds]));
    } catch {
      toast.error('Could not save conversation favorites on this device.');
    }
  }, [favoriteIds, favoritesKey]);

  useEffect(() => {
    try {
      writePinnedIds(localStorage, pinnedKey, pinnedIds);
    } catch {
      toast.error('Could not save pinned conversations on this device.');
    }
  }, [pinnedIds, pinnedKey]);

  const toggleFavorite = (conversationId: string) => {
    setFavoriteIds((current) => {
      const next = new Set(current);
      if (next.has(conversationId)) next.delete(conversationId);
      else next.add(conversationId);
      return next;
    });
  };

  const togglePinned = (conversationId: string) => {
    setPinnedIds((current) => {
      const next = new Set(current);
      if (next.has(conversationId)) next.delete(conversationId);
      else next.add(conversationId);
      return next;
    });
  };

  return (
    <aside className="flex h-full w-full flex-col" aria-label="Conversations">
      <ProfileHeader />

      {status === 'reconnecting' && (
        <div role="status" className="mx-3 mb-2 flex items-center gap-2 rounded-lg bg-amber-500/10 px-3 py-2 text-xs font-medium text-amber-600 dark:text-amber-400">
          <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
          Connection lost — reconnecting…
          <Spinner className="ml-auto" label="Reconnecting" />
        </div>
      )}

      <div className="mx-3 mt-3 flex items-center gap-2 pb-3">
        <div className="relative flex-1">
          <Input
            aria-label="Search people"
            placeholder="Search people…"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && setSearch('')}
            leftIcon={<Search className="h-4 w-4" />}
            className="bg-surface-2 pr-8 [&::-webkit-search-cancel-button]:hidden"
            autoComplete="off"
          />
          {searching && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted hover:text-fg"
              aria-label="Clear search"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
        <Button variant="secondary" size="icon" onClick={() => setGroupOpen(true)} aria-label="New group" title="New group">
          <SquarePen className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>

      {!searching && (
        <div className="flex gap-2 px-3 pb-3" role="group" aria-label="Conversation filters">
          {(['all', 'unread', 'favorites', 'pinned'] as const).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setFilter(option)}
              aria-pressed={filter === option}
              className={
                filter === option
                  ? 'rounded-full bg-accent px-3 py-1.5 text-xs font-semibold text-accent-fg'
                  : 'rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-medium text-muted hover:bg-surface-2 hover:text-fg'
              }
            >
              {option === 'all'
                ? 'All'
                : option === 'unread'
                  ? `Unread${unreadCount > 0 ? ` ${unreadCount}` : ''}`
                  : option === 'favorites'
                    ? 'Favorites'
                    : 'Pinned'}
            </button>
          ))}
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto">
        {searching ? (
          <UserSearchResults search={search} onDone={() => setSearch('')} />
        ) : (
          <ConversationList
            activeId={activeId}
            filter={filter}
            favoriteIds={favoriteIds}
            pinnedIds={pinnedIds}
            onToggleFavorite={toggleFavorite}
            onTogglePinned={togglePinned}
            onNewGroup={() => setGroupOpen(true)}
          />
        )}
      </div>

      <NewGroupModal open={groupOpen} onClose={() => setGroupOpen(false)} />
    </aside>
  );
}
