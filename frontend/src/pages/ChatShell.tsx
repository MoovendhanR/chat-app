import { useLocation, useParams } from 'react-router-dom';
import { MessagesSquare } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Sidebar } from '@/components/sidebar/Sidebar';
import { ChatPane } from '@/components/chat/ChatPane';
import { EmptyState } from '@/components/ui';
import { CallsPage } from '@/pages/CallsPage';
import { DesktopNavigationRail } from '@/components/sidebar/DesktopNavigationRail';

export function ChatShell() {
  const { conversationId } = useParams();
  const { pathname } = useLocation();
  const hasChat = !!conversationId;
  const isCalls = pathname === '/calls';

  return (
    <div className="flex h-full overflow-hidden bg-bg">
      <a href="#chat-main" className="sr-only-focusable fixed left-2 top-2 z-50 rounded-lg bg-surface px-3 py-2 text-sm shadow-pop">
        Skip to conversation
      </a>
      <DesktopNavigationRail />
      {/* Below md only one pane is visible: the list, or the open chat. */}
      <div
        className={cn(
          'h-full w-full shrink-0 border-r border-border bg-surface md:flex md:w-[340px] lg:w-[380px]',
          hasChat ? 'hidden' : 'flex',
        )}
      >
        {isCalls ? <CallsPage /> : <Sidebar activeId={conversationId} />}
      </div>
      <main id="chat-main" className={cn('h-full min-w-0 flex-1', hasChat ? 'flex' : 'hidden md:flex')}>
        {conversationId ? (
          <ChatPane key={conversationId} conversationId={conversationId} />
        ) : isCalls ? (
          <div className="flex flex-1 items-center justify-center">
            <EmptyState
              icon={<MessagesSquare className="h-7 w-7" />}
              title="Your call history"
              description="Choose a recent call to open the conversation, or start a new call from the list."
            />
          </div>
        ) : (
          <div className="flex flex-1 items-center justify-center">
            <EmptyState
              icon={<MessagesSquare className="h-7 w-7" />}
              title="Your messages live here"
              description="Pick a conversation from the list, search for someone to start a chat, or create a group."
            />
          </div>
        )}
      </main>
    </div>
  );
}
