import { MessageCirclePlus, RefreshCw } from 'lucide-react';
import { useConversations } from '@/hooks/useConversations';
import { Button, EmptyState, Skeleton } from '@/components/ui';
import { errorMessage } from '@/lib/api';
import { ConversationItem } from './ConversationItem';
import { filterConversations, sortPinnedConversations, type ConversationFilter } from '@/lib/conversationFilters';

type Props = {
  activeId?: string;
  filter: ConversationFilter;
  favoriteIds: ReadonlySet<string>;
  pinnedIds: ReadonlySet<string>;
  onToggleFavorite: (conversationId: string) => void;
  onTogglePinned: (conversationId: string) => void;
  onNewGroup: () => void;
};

export function ConversationList(props: Props) {
  const { activeId, filter, favoriteIds, pinnedIds, onToggleFavorite, onTogglePinned, onNewGroup } = props;
  const { data, isPending, isError, error, refetch } = useConversations();

  if (isPending) {
    return (
      <div className="space-y-1 px-3" aria-busy="true" aria-label="Loading conversations">
        {Array.from({ length: 7 }).map((_, i) => (
          <div key={i} className="flex items-center gap-3 p-2.5">
            <Skeleton className="h-11 w-11 rounded-full" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-3 w-2/5" />
              <Skeleton className="h-3 w-4/5" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (isError) {
    return (
      <EmptyState
        title="Couldn't load conversations"
        description={errorMessage(error)}
        action={
          <Button variant="outline" size="sm" onClick={() => void refetch()} leftIcon={<RefreshCw className="h-4 w-4" />}>
            Retry
          </Button>
        }
      />
    );
  }

  const conversations = sortPinnedConversations(
    filterConversations(data, filter, favoriteIds, pinnedIds),
    pinnedIds,
  );

  if (conversations.length === 0) {
    const emptyText: readonly [string, string] =
      filter === 'unread'
        ? ['No unread conversations', 'You’re all caught up.']
        : filter === 'favorites'
          ? ['No favorites yet', 'Use the star on a conversation to add it here.']
          : filter === 'pinned'
            ? ['No pinned conversations', 'Use the pin on a conversation to keep it at the top.']
          : ['No conversations yet', 'Search for someone above to start chatting, or create a group.'];
    return (
      <EmptyState
        icon={<MessageCirclePlus className="h-6 w-6" />}
        title={emptyText[0]}
        description={emptyText[1]}
        action={
          filter === 'all' ? (
            <Button size="sm" onClick={onNewGroup}>
              New group
            </Button>
          ) : undefined
        }
      />
    );
  }

  return (
    <nav aria-label="Conversation list" className="px-2 pb-3">
      <ul className="space-y-0.5">
        {conversations.map((c) => (
          <li key={c._id}>
            <ConversationItem
              conversation={c}
              active={c._id === activeId}
              favorite={favoriteIds.has(c._id)}
              pinned={pinnedIds.has(c._id)}
              onToggleFavorite={onToggleFavorite}
              onTogglePinned={onTogglePinned}
            />
          </li>
        ))}
      </ul>
    </nav>
  );
}
