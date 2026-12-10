import { memo } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/cn';
import { Avatar, Badge } from '@/components/ui';
import { useCurrentUser } from '@/hooks/useAuth';
import { useIsOnline, useTypingUsers } from '@/stores/realtime';
import { formatListTime, getConversationTitle, getMessagePreview, getOtherParticipant, typingLabel } from '@/lib/format';
import type { Conversation } from '@/types';

export const ConversationItem = memo(function ConversationItem({ conversation, active }: { conversation: Conversation; active: boolean }) {
  const me = useCurrentUser();
  const isGroup = conversation.type === 'group';
  const other = isGroup ? undefined : getOtherParticipant(conversation, me._id);
  const online = useIsOnline(other?._id);
  const typingIds = useTypingUsers(conversation._id);
  const title = getConversationTitle(conversation, me._id);
  const unread = active ? 0 : conversation.unreadCount;

  const typingText = typingLabel(conversation, typingIds);

  const time = conversation.lastMessage?.createdAt ?? conversation.updatedAt;

  return (
    <Link
      to={`/c/${conversation._id}`}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'group flex items-center gap-3 rounded-xl px-2.5 py-2.5 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
        active ? 'bg-accent/10' : 'hover:bg-surface-2',
      )}
    >
      <Avatar
        name={title}
        src={isGroup ? undefined : other?.avatarUrl}
        group={isGroup}
        online={isGroup ? undefined : online}
        size="lg"
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <span className={cn('truncate text-sm', unread > 0 ? 'font-semibold' : 'font-medium')}>{title}</span>
          <time dateTime={time} className={cn('ml-auto shrink-0 text-[11px]', unread > 0 ? 'font-semibold text-accent' : 'text-muted')}>
            {formatListTime(time)}
          </time>
        </div>
        <div className="mt-0.5 flex items-center gap-2">
          {typingText ? (
            <span className="truncate text-[13px] font-medium italic text-accent">{typingText}</span>
          ) : (
            <span
              className={cn(
                'truncate text-[13px]',
                unread > 0 ? 'text-fg' : 'text-muted',
                conversation.lastMessage?.type === 'system' && 'italic',
              )}
            >
              {getMessagePreview(conversation.lastMessage, me._id, isGroup)}
            </span>
          )}
          {unread > 0 && (
            <Badge className="ml-auto" aria-label={`${unread} unread message${unread === 1 ? '' : 's'}`}>
              {unread > 99 ? '99+' : unread}
            </Badge>
          )}
        </div>
      </div>
    </Link>
  );
});
