import { MessageCirclePlus, RefreshCw } from 'lucide-react';
import { useConversations } from '@/hooks/useConversations';
import { Button, EmptyState, Skeleton } from '@/components/ui';
import { errorMessage } from '@/lib/api';
import { ConversationItem } from './ConversationItem';

export function ConversationList({ activeId, onNewGroup }: { activeId?: string; onNewGroup: () => void }) {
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

  if (data.length === 0) {
    return (
      <EmptyState
        icon={<MessageCirclePlus className="h-6 w-6" />}
        title="No conversations yet"
        description="Search for someone above to start chatting, or create a group."
        action={
          <Button size="sm" onClick={onNewGroup}>
            New group
          </Button>
        }
      />
    );
  }

  return (
    <nav aria-label="Conversation list" className="px-2 pb-3">
      <ul className="space-y-0.5">
        {data.map((c) => (
          <li key={c._id}>
            <ConversationItem conversation={c} active={c._id === activeId} />
          </li>
        ))}
      </ul>
    </nav>
  );
}
