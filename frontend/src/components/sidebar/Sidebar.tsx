import { useState } from 'react';
import { Search, SquarePen, X, WifiOff } from 'lucide-react';
import { ProfileHeader } from './ProfileHeader';
import { ConversationList } from './ConversationList';
import { UserSearchResults } from './UserSearchResults';
import { NewGroupModal } from './NewGroupModal';
import { Button, Input, Spinner } from '@/components/ui';
import { useRealtimeStore } from '@/stores/realtime';

export function Sidebar({ activeId }: { activeId?: string }) {
  const [search, setSearch] = useState('');
  const [groupOpen, setGroupOpen] = useState(false);
  const status = useRealtimeStore((s) => s.status);
  const searching = search.trim().length > 0;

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

      <div className="flex items-center gap-2 px-3 pb-3">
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

      <div className="min-h-0 flex-1 overflow-y-auto">
        {searching ? (
          <UserSearchResults search={search} onDone={() => setSearch('')} />
        ) : (
          <ConversationList activeId={activeId} onNewGroup={() => setGroupOpen(true)} />
        )}
      </div>

      <NewGroupModal open={groupOpen} onClose={() => setGroupOpen(false)} />
    </aside>
  );
}
