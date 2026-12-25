import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ChevronDown, ChevronUp, MoreVertical, Phone, Search, Sparkles, Video, X } from 'lucide-react';
import { Avatar, Button } from '@/components/ui';
import { useCurrentUser } from '@/hooks/useAuth';
import { useRealtimeStore, useTypingUsers } from '@/stores/realtime';
import { formatLastSeen, getConversationTitle, getOtherParticipant, typingLabel } from '@/lib/format';
import {
  getNextSearchMatchIndex,
  getPreviousSearchMatchIndex,
  getSearchMatchLabel,
  getSearchMatchPosition,
} from '@/lib/chatSearch';
import { ConversationInfoDrawer } from './ConversationInfoDrawer';
import { SummaryModal } from './SummaryModal';
import { useVoiceCall } from '@/providers/voiceCallContext';
import type { Conversation } from '@/types';

type Props = {
  conversation: Conversation;
  aiEnabled: boolean;
  searchQuery: string;
  searchMatchCount: number;
  searchMatchIndex: number;
  onSearchQuery: (query: string) => void;
  onSearchMatchIndex: (index: number) => void;
};

export function ChatHeader({
  conversation,
  aiEnabled,
  searchQuery,
  searchMatchCount,
  searchMatchIndex,
  onSearchQuery,
  onSearchMatchIndex,
}: Props) {
  const me = useCurrentUser();
  const [infoOpen, setInfoOpen] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const isGroup = conversation.type === 'group';
  const other = isGroup ? undefined : getOtherParticipant(conversation, me._id);
  const online = useRealtimeStore((s) => s.online);
  const lastSeenMap = useRealtimeStore((s) => s.lastSeen);
  const typingIds = useTypingUsers(conversation._id);
  const { call, startCall } = useVoiceCall();
  const title = getConversationTitle(conversation, me._id);
  const typing = typingLabel(conversation, typingIds);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLocaleLowerCase() === 'f') {
        event.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  let status: string;
  if (isGroup) {
    const count = conversation.participants.length;
    const onlineCount = conversation.participants.filter((p) => p._id !== me._id && online.has(p._id)).length;
    status = `${count} member${count === 1 ? '' : 's'}${onlineCount > 0 ? ` · ${onlineCount} online` : ''}`;
  } else if (other && online.has(other._id)) {
    status = 'Online';
  } else {
    status = formatLastSeen(other ? lastSeenMap[other._id] ?? other.lastSeen : undefined);
  }

  return (
    <header className="flex h-16 shrink-0 items-center gap-2 border-b border-border bg-surface/80 px-2 backdrop-blur sm:px-4">
      <Link
        to="/"
        className="rounded-lg p-2 text-muted transition hover:bg-surface-2 hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent md:hidden"
        aria-label="Back to conversations"
      >
        <ArrowLeft className="h-5 w-5" aria-hidden="true" />
      </Link>
      {searchOpen ? (
        <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl bg-surface-2 px-3">
          <Search className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
          <input
            autoFocus
            value={searchQuery}
            onChange={(event) => onSearchQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                onSearchQuery('');
                setSearchOpen(false);
              } else if (event.key === 'Enter' && searchMatchCount > 0) {
                event.preventDefault();
                onSearchMatchIndex(
                  event.shiftKey
                    ? getPreviousSearchMatchIndex(searchMatchIndex, searchMatchCount)
                    : getNextSearchMatchIndex(searchMatchIndex, searchMatchCount),
                );
              }
            }}
            placeholder="Search in conversation"
            aria-label="Search in conversation"
            className="h-10 min-w-0 flex-1 bg-transparent text-sm text-fg placeholder:text-muted focus:outline-none"
          />
          <button
            type="button"
            onClick={() => {
              onSearchQuery('');
              setSearchOpen(false);
            }}
            className="rounded-lg p-1 text-muted hover:bg-surface hover:text-fg"
            aria-label="Close conversation search"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
          {searchQuery.trim() && (
            <>
              <span className="shrink-0 text-xs text-muted" aria-live="polite">
                {getSearchMatchLabel(searchMatchCount)} · {getSearchMatchPosition(searchMatchIndex, searchMatchCount)}
              </span>
              <button
                type="button"
                onClick={() =>
                  onSearchMatchIndex(getPreviousSearchMatchIndex(searchMatchIndex, searchMatchCount))
                }
                disabled={searchMatchCount <= 1}
                className="rounded-lg p-1 text-muted hover:bg-surface hover:text-fg disabled:opacity-40"
                aria-label="Previous search match"
              >
                <ChevronUp className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onSearchMatchIndex(getNextSearchMatchIndex(searchMatchIndex, searchMatchCount))}
                disabled={searchMatchCount <= 1}
                className="rounded-lg p-1 text-muted hover:bg-surface hover:text-fg disabled:opacity-40"
                aria-label="Next search match"
              >
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              </button>
            </>
          )}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setInfoOpen(true)}
          className="flex min-w-0 flex-1 items-center gap-3 rounded-xl p-1 text-left transition hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          aria-label={`${title} — view details`}
        >
          <Avatar
            name={title}
            src={isGroup ? undefined : other?.avatarUrl}
            group={isGroup}
            online={isGroup ? undefined : !!other && online.has(other._id)}
          />
          <span className="min-w-0">
            <span className="block truncate text-[15px] font-semibold">{title}</span>
            <span className={typing ? 'block truncate text-xs font-medium text-accent' : 'block truncate text-xs text-muted'} aria-live="polite">
              {typing ?? status}
            </span>
          </span>
        </button>
      )}
      <div className="flex items-center gap-1">
        {other && (
          <>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => void startCall(conversation._id, 'video')}
              disabled={call.phase !== 'idle'}
              aria-label={`Start video call with ${other.fullName}`}
              title="Start video call"
            >
              <Video className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => void startCall(conversation._id, 'audio')}
              disabled={call.phase !== 'idle'}
              aria-label={`Start audio call with ${other.fullName}`}
              title="Start audio call"
            >
              <Phone className="h-4 w-4" aria-hidden="true" />
            </Button>
          </>
        )}
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={() => setSearchOpen(true)}
          aria-label="Search conversation"
          title="Search conversation (Ctrl/Cmd + F)"
        >
          <Search className="h-4 w-4" aria-hidden="true" />
        </Button>
        {aiEnabled && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setSummaryOpen(true)}
            leftIcon={<Sparkles className="h-4 w-4" aria-hidden="true" />}
            aria-label="Summarize conversation"
          >
            <span className="hidden sm:inline">Summarize</span>
          </Button>
        )}
        <Button variant="ghost" size="icon-sm" onClick={() => setInfoOpen(true)} aria-label="Conversation menu" title="Conversation menu">
          <MoreVertical className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>
      <ConversationInfoDrawer conversation={conversation} open={infoOpen} onClose={() => setInfoOpen(false)} />
      {aiEnabled && <SummaryModal conversationId={conversation._id} open={summaryOpen} onClose={() => setSummaryOpen(false)} />}
    </header>
  );
}
