import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, MessagesSquare, RefreshCw } from 'lucide-react';
import { useMessages } from '@/hooks/useMessages';
import { useCurrentUser } from '@/hooks/useAuth';
import { buildTimeline } from '@/lib/timeline';
import { errorMessage } from '@/lib/api';
import { filterMessagesForSearch } from '@/lib/chatSearch';
import { Badge, Button, EmptyState, Skeleton, Spinner } from '@/components/ui';
import { MessageBubble } from './MessageBubble';
import { Lightbox } from './Lightbox';
import type { Attachment, ClientMessage, Conversation } from '@/types';

const NEAR_BOTTOM_PX = 120;

type Props = {
  conversation: Conversation;
  searchQuery: string;
  searchMatchIndex: number;
  onSearchMatchCount: (count: number) => void;
  onRetry: (m: ClientMessage) => void;
  onDiscard: (m: ClientMessage) => void;
};

export const MessageList = memo(function MessageList({
  conversation,
  searchQuery,
  searchMatchIndex,
  onSearchMatchCount,
  onRetry,
  onDiscard,
}: Props) {
  const me = useCurrentUser();
  const { messages, isPending, isError, error, refetch, hasNextPage, isFetchingNextPage, fetchNextPage } = useMessages(
    conversation._id,
  );
  const filteredMessages = useMemo(
    () => filterMessagesForSearch(messages, searchQuery),
    [messages, searchQuery],
  );
  const activeSearchMatchId = searchQuery.trim() ? filteredMessages[searchMatchIndex]?._id : undefined;
  const timeline = useMemo(() => buildTimeline(filteredMessages, me._id), [filteredMessages, me._id]);
  const participantIds = useMemo(() => conversation.participants.map((p) => p._id), [conversation.participants]);

  const scrollRef = useRef<HTMLDivElement>(null);
  const topSentinelRef = useRef<HTMLDivElement>(null);
  // Scroll geometry as of the previous commit, used to restore position / decide on auto-scroll.
  const snapshot = useRef({ scrollHeight: 0, scrollTop: 0, clientHeight: 0 });
  const edges = useRef<{ first?: string; last?: string }>({});
  // Whether the view should follow new content. Growing content (an image finishing loading) can fire
  // a scroll event that looks like "far from the bottom", so only an upward scroll unpins the view.
  const pinned = useRef(true);
  const [atBottom, setAtBottom] = useState(true);
  const [newCount, setNewCount] = useState(0);
  const [lightbox, setLightbox] = useState<Attachment | null>(null);

  useEffect(() => {
    onSearchMatchCount(searchQuery.trim() ? filteredMessages.length : 0);
  }, [filteredMessages.length, onSearchMatchCount, searchQuery]);

  useEffect(() => {
    if (!activeSearchMatchId) return;
    const activeMatch = scrollRef.current?.querySelector('[data-search-match-active="true"]');
    activeMatch?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [activeSearchMatchId]);

  const takeSnapshot = () => {
    const el = scrollRef.current;
    if (el) snapshot.current = { scrollHeight: el.scrollHeight, scrollTop: el.scrollTop, clientHeight: el.clientHeight };
  };

  const scrollToBottom = useCallback((smooth = false) => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
  }, []);

  // Keep position stable when older messages are prepended; stick to bottom for new ones.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const first = messages[0]?._id;
    const last = messages[messages.length - 1];
    const prev = edges.current;

    if (!prev.last && last) {
      el.scrollTop = el.scrollHeight; // initial load
      pinned.current = true;
    } else if (first !== prev.first && last?._id === prev.last) {
      el.scrollTop = snapshot.current.scrollTop + (el.scrollHeight - snapshot.current.scrollHeight);
    } else if (last && last._id !== prev.last) {
      const s = snapshot.current;
      const wasNearBottom = s.scrollHeight - s.scrollTop - s.clientHeight < NEAR_BOTTOM_PX;
      const isOwn = last.sender._id === me._id;
      // An optimistic message resolving to its server id is not "new".
      const replacedOwn = isOwn && !!prev.last?.startsWith('temp-') && !last._id.startsWith('temp-');
      if (wasNearBottom || pinned.current || (isOwn && !replacedOwn)) {
        el.scrollTop = el.scrollHeight;
        pinned.current = true;
        setNewCount(0);
      } else if (!isOwn && !replacedOwn) {
        setNewCount((n) => n + 1);
      }
    }
    edges.current = { first, last: last?._id };
    takeSnapshot();
  }, [messages, me._id]);

  // Load older messages when the top sentinel scrolls into view.
  useEffect(() => {
    const root = scrollRef.current;
    const target = topSentinelRef.current;
    if (!root || !target || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && hasNextPage && !isFetchingNextPage) {
          takeSnapshot();
          void fetchNextPage();
        }
      },
      { root, rootMargin: '300px 0px 0px 0px' },
    );
    io.observe(target);
    return () => io.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage, isPending]);

  const onScroll = () => {
    const prevTop = snapshot.current.scrollTop;
    takeSnapshot();
    const s = snapshot.current;
    const near = s.scrollHeight - s.scrollTop - s.clientHeight < NEAR_BOTTOM_PX;
    if (near) pinned.current = true;
    else if (s.scrollTop < prevTop) pinned.current = false;
    setAtBottom(near);
    if (near) setNewCount(0);
  };

  // Images change height after load: keep following the bottom if the view was pinned there.
  const onMediaLoad = useCallback(() => {
    if (pinned.current) scrollToBottom();
    takeSnapshot();
  }, [scrollToBottom]);

  if (isPending) {
    return (
      <div className="flex flex-1 flex-col justify-end gap-3 overflow-hidden p-4" aria-busy="true" aria-label="Loading messages">
        {[40, 64, 52, 30, 58].map((w, i) => (
          <div key={i} style={{ width: `${w}%` }} className={i % 2 ? 'ml-auto' : undefined}>
            <Skeleton className="h-10 rounded-2xl" />
          </div>
        ))}
      </div>
    );
  }

  if (isError) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <EmptyState
          title="Couldn't load messages"
          description={errorMessage(error)}
          action={
            <Button variant="outline" size="sm" onClick={() => void refetch()} leftIcon={<RefreshCw className="h-4 w-4" />}>
              Retry
            </Button>
          }
        />
      </div>
    );
  }

  const isGroup = conversation.type === 'group';

  return (
    <div className="relative min-h-0 flex-1">
      <div
        ref={scrollRef}
        onScroll={onScroll}
        className="h-full overflow-y-auto overscroll-contain px-3 py-4 [overflow-anchor:none] sm:px-6"
        role="log"
        aria-label="Messages"
        aria-live="off"
        tabIndex={0}
      >
        <div ref={topSentinelRef} aria-hidden="true" />
        {isFetchingNextPage && (
          <div className="flex justify-center py-2 text-muted">
            <Spinner label="Loading older messages" />
          </div>
        )}
        {!hasNextPage && messages.length > 0 && (
          <p className="pb-4 pt-2 text-center text-xs text-muted">This is the beginning of the conversation.</p>
        )}

        {filteredMessages.length === 0 ? (
          <EmptyState
            className="h-full"
            icon={<MessagesSquare className="h-6 w-6" />}
            title={searchQuery.trim() ? 'No matching messages' : 'No messages yet'}
            description={
              searchQuery.trim()
                ? `Nothing in this conversation matches “${searchQuery.trim()}”.`
                : 'Say hello 👋 — your first message starts the conversation.'
            }
          />
        ) : (
          <ol className="mx-auto flex max-w-3xl flex-col">
            {timeline.map((item) => {
              if (item.kind === 'day') {
                return (
                  <li key={item.key} className="sticky top-0 z-10 my-3 flex justify-center">
                    <span className="rounded-full border border-border bg-surface/90 px-3 py-1 text-[11px] font-medium text-muted shadow-soft backdrop-blur">
                      {item.label}
                    </span>
                  </li>
                );
              }
              if (item.kind === 'system') {
                return (
                  <li key={item.key} className="my-2 flex justify-center">
                    <span className="max-w-[85%] rounded-full bg-surface-2 px-3 py-1 text-center text-xs text-muted">
                      {item.message.text}
                    </span>
                  </li>
                );
              }
              return (
                <MessageBubble
                  key={item.key}
                  item={item}
                  isGroup={isGroup}
                  participantIds={participantIds}
                  onOpenImage={setLightbox}
                  onMediaLoad={onMediaLoad}
                  onRetry={onRetry}
                  onDiscard={onDiscard}
                  searchMatch={!!searchQuery.trim()}
                  activeSearchMatch={item.message._id === activeSearchMatchId}
                  searchQuery={searchQuery}
                />
              );
            })}
          </ol>
        )}
      </div>

      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {newCount > 0 ? `${newCount} new message${newCount === 1 ? '' : 's'}` : ''}
      </div>

      {!atBottom && (
        <button
          type="button"
          onClick={() => {
            scrollToBottom(true);
            setNewCount(0);
          }}
          className="absolute bottom-4 right-4 flex h-10 items-center gap-1.5 rounded-full border border-border bg-surface px-3 text-sm font-medium text-fg shadow-pop transition hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent animate-pop-in"
          aria-label={newCount > 0 ? `Jump to latest, ${newCount} new` : 'Jump to latest'}
        >
          <ArrowDown className="h-4 w-4" aria-hidden="true" />
          {newCount > 0 && <Badge>{newCount}</Badge>}
        </button>
      )}

      <Lightbox attachment={lightbox} onClose={() => setLightbox(null)} />
    </div>
  );
});
