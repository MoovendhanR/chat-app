import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  ArrowLeft,
  LoaderCircle,
  Phone,
  PhoneCall,
  PhoneIncoming,
  PhoneMissed,
  PhoneOutgoing,
  Plus,
  Search,
  Star,
  UserRoundPlus,
  Video,
} from 'lucide-react';
import { Avatar, Button, EmptyState, Input, Modal, Spinner } from '@/components/ui';
import { UserPicker } from '@/components/sidebar/UserPicker';
import { useCurrentUser } from '@/hooks/useAuth';
import { useDebounce } from '@/hooks/useDebounce';
import { useOpenDirect } from '@/hooks/useConversations';
import { api, errorMessage } from '@/lib/api';
import { formatListTime } from '@/lib/format';
import { qk } from '@/lib/queryKeys';
import { useVoiceCall } from '@/providers/voiceCallContext';
import type { CallHistoryEntry, PublicUser } from '@/types';

const FAVORITES_PREFIX = 'relay-call-favorites:';
const PAGE_SIZE = 30;

function isPublicUser(value: unknown): value is PublicUser {
  if (!value || typeof value !== 'object') return false;
  const user = value as Record<string, unknown>;
  return (
    typeof user._id === 'string' &&
    typeof user.fullName === 'string' &&
    typeof user.username === 'string' &&
    typeof user.lastSeen === 'string' &&
    (user.avatarUrl === undefined || typeof user.avatarUrl === 'string')
  );
}

function readFavorites(userId: string): PublicUser[] {
  try {
    const stored = localStorage.getItem(`${FAVORITES_PREFIX}${userId}`);
    const parsed: unknown = stored ? JSON.parse(stored) : [];
    return Array.isArray(parsed) ? parsed.filter(isPublicUser) : [];
  } catch {
    return [];
  }
}

function CallContactModal({
  action,
  favorites,
  onClose,
  onSaveFavorites,
}: {
  action: 'call' | 'favorite';
  favorites: PublicUser[];
  onClose: () => void;
  onSaveFavorites: (users: PublicUser[]) => void;
}) {
  const [selected, setSelected] = useState<PublicUser[]>([]);
  const openDirect = useOpenDirect();
  const { call, startCall } = useVoiceCall();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (action === 'favorite') {
      onSaveFavorites(selected);
      onClose();
      return;
    }

    const peer = selected[0];
    if (!peer || selected.length !== 1) return;
    try {
      const conversation = await openDirect.mutateAsync(peer._id);
      await startCall(conversation._id);
      onClose();
    } catch (error) {
      toast.error(errorMessage(error, 'Could not start the call.'));
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={action === 'call' ? 'Start a call' : 'Add favourites'}
      description={action === 'call' ? 'Choose one person to call.' : 'Choose people to add to your call favourites.'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button
            type="submit"
            form="call-contact-form"
            loading={openDirect.isPending}
            disabled={action === 'call' ? selected.length !== 1 || call.phase !== 'idle' : selected.length === 0}
          >
            {action === 'call' ? 'Call' : `Add ${selected.length || ''} favourite${selected.length === 1 ? '' : 's'}`}
          </Button>
        </>
      }
    >
      <form id="call-contact-form" onSubmit={(event) => void submit(event)}>
        <UserPicker
          selected={selected}
          onChange={setSelected}
          excludeIds={action === 'favorite' ? favorites.map((user) => user._id) : []}
          label="People"
        />
      </form>
    </Modal>
  );
}

function CallRow({
  entry,
  onCall,
  callDisabled,
}: {
  entry: CallHistoryEntry;
  onCall: (conversationId: string) => void;
  callDisabled: boolean;
}) {
  const direction = entry.direction === 'outgoing' ? 'Outgoing' : 'Incoming';
  const detail = entry.status === 'completed' ? entry.duration : entry.status;
  const label = `${direction}${detail ? ` · ${detail === 'missed' ? 'Missed' : detail === 'declined' ? 'Declined' : detail}` : ''}`;
  const DirectionIcon = entry.status === 'missed' ? PhoneMissed : entry.direction === 'outgoing' ? PhoneOutgoing : PhoneIncoming;
  const CallIcon = entry.kind === 'video' ? Video : Phone;

  return (
    <li className="group flex items-center gap-3 rounded-xl px-3 py-3 transition hover:bg-surface-2">
      <Avatar name={entry.peer.fullName} src={entry.peer.avatarUrl} size="lg" />
      <Link to={`/c/${entry.conversationId}`} className="min-w-0 flex-1 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
        <span className="block truncate text-[15px] font-medium text-fg">{entry.peer.fullName}</span>
        <span className={`mt-0.5 flex items-center gap-1 text-sm ${entry.status === 'missed' ? 'text-danger' : 'text-muted'}`}>
          <DirectionIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
          {entry.kind === 'video' && <Video className="h-3.5 w-3.5 shrink-0" aria-label="Video call" />}
          <span className="truncate">{label}</span>
        </span>
      </Link>
      <time className="shrink-0 text-xs text-muted" dateTime={entry.createdAt}>{formatListTime(entry.createdAt)}</time>
      <Button
        variant="ghost"
        size="icon-sm"
        className="ml-1"
        onClick={() => onCall(entry.conversationId)}
        disabled={callDisabled}
        aria-label={`Call ${entry.peer.fullName}`}
        title={`Call ${entry.peer.fullName}`}
      >
        <CallIcon className="h-4 w-4" aria-hidden="true" />
      </Button>
    </li>
  );
}

export function CallsPage() {
  const me = useCurrentUser();
  const [search, setSearch] = useState('');
  const searchTerm = useDebounce(search.trim(), 250);
  const [favorites, setFavorites] = useState<PublicUser[]>(() => readFavorites(me._id));
  const [contactAction, setContactAction] = useState<'call' | 'favorite' | null>(null);
  const { call, startCall } = useVoiceCall();
  const openDirect = useOpenDirect();

  useEffect(() => {
    try {
      localStorage.setItem(`${FAVORITES_PREFIX}${me._id}`, JSON.stringify(favorites));
    } catch {
      toast.error('Could not save your call favourites on this device.');
    }
  }, [favorites, me._id]);

  const history = useInfiniteQuery({
    queryKey: qk.calls(searchTerm),
    queryFn: ({ pageParam }) => api.callHistory(searchTerm, pageParam, PAGE_SIZE),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    staleTime: 30_000,
  });
  const calls = useMemo(() => history.data?.pages.flatMap((page) => page.calls) ?? [], [history.data]);

  const saveFavorites = (selected: PublicUser[]) => {
    setFavorites((current) => {
      const byId = new Map(current.map((user) => [user._id, user]));
      selected.forEach((user) => byId.set(user._id, user));
      return [...byId.values()];
    });
  };

  const callPeer = async (peer: PublicUser, conversationId?: string) => {
    if (call.phase !== 'idle') {
      toast.error('Finish the current call before starting another.');
      return;
    }
    try {
      const conversation = conversationId ? { _id: conversationId } : await openDirect.mutateAsync(peer._id);
      await startCall(conversation._id);
    } catch (error) {
      toast.error(errorMessage(error, 'Could not start the call.'));
    }
  };

  return (
    <aside className="flex h-full w-full flex-col" aria-label="Call history">
      <header className="flex items-center gap-3 px-5 pb-3 pt-5">
        <Link
          to="/"
          className="rounded-lg p-2 text-muted transition hover:bg-surface-2 hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          aria-label="Back to messages"
          title="Messages"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
        </Link>
        <h1 className="min-w-0 flex-1 text-2xl font-semibold tracking-tight text-fg">Calls</h1>
        <Button
          className="h-11 w-11 rounded-full bg-emerald-600 text-white hover:bg-emerald-700"
          size="icon"
          onClick={() => setContactAction('call')}
          disabled={call.phase !== 'idle'}
          aria-label="Start a new call"
          title="Start a new call"
        >
          <span className="relative">
            <PhoneCall className="h-5 w-5" aria-hidden="true" />
            <Plus className="absolute -right-2 -top-2 h-3.5 w-3.5 rounded-full bg-emerald-600" aria-hidden="true" />
          </span>
        </Button>
      </header>

      <div className="px-5 pb-5">
        <Input
          aria-label="Search calls"
          placeholder="Search name or @username"
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          leftIcon={<Search className="h-4 w-4" />}
          className="h-11 rounded-full border-transparent bg-surface-2 pl-10"
          autoComplete="off"
        />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-4">
        <section aria-labelledby="call-favorites-heading">
          <h2 id="call-favorites-heading" className="px-2 pb-3 pt-1 text-base font-semibold text-fg">Favourites</h2>
          {favorites.length === 0 ? (
            <button
              type="button"
              onClick={() => setContactAction('favorite')}
              className="flex w-full items-center gap-3 rounded-xl px-2 py-3 text-left transition hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-600 text-white">
                <UserRoundPlus className="h-6 w-6" aria-hidden="true" />
              </span>
              <span className="font-medium text-fg">Add favourite</span>
            </button>
          ) : (
            <div className="flex items-center gap-4 overflow-x-auto px-2 pb-2">
              {favorites.map((favorite) => (
                <div key={favorite._id} className="flex w-16 shrink-0 flex-col items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void callPeer(favorite)}
                    disabled={call.phase !== 'idle' || openDirect.isPending}
                    className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    aria-label={`Call favourite ${favorite.fullName}`}
                  >
                    <Avatar name={favorite.fullName} src={favorite.avatarUrl} size="lg" />
                  </button>
                  <span className="w-full truncate text-center text-xs text-fg">{favorite.fullName.split(' ')[0]}</span>
                </div>
              ))}
              <button
                type="button"
                onClick={() => setContactAction('favorite')}
                className="flex w-16 shrink-0 flex-col items-center gap-1.5 rounded-xl py-1 text-muted transition hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                aria-label="Add favourite"
              >
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-surface-2">
                  <Star className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="text-xs">Add</span>
              </button>
            </div>
          )}
        </section>

        <section aria-labelledby="recent-calls-heading" className="mt-5">
          <h2 id="recent-calls-heading" className="px-2 pb-2 text-base font-semibold text-fg">Recent</h2>
          {history.isPending ? (
            <div className="flex items-center justify-center py-10" aria-label="Loading calls" aria-busy="true">
              <Spinner label="Loading calls" />
            </div>
          ) : history.isError ? (
            <EmptyState
              title="Couldn't load calls"
              description={errorMessage(history.error)}
              action={<Button variant="outline" size="sm" onClick={() => void history.refetch()}>Try again</Button>}
            />
          ) : calls.length === 0 ? (
            <EmptyState
              icon={<Phone className="h-6 w-6" />}
              title={searchTerm ? 'No matching calls' : 'No recent calls'}
              description={searchTerm ? 'Try another name or username.' : 'Your completed and missed calls will appear here.'}
              className="py-8"
            />
          ) : (
            <>
              <ul aria-label="Recent calls" className="space-y-0.5">
                {calls.map((entry) => (
                  <CallRow
                    key={entry.id}
                    entry={entry}
                    onCall={(conversationId) => void callPeer(entry.peer, conversationId)}
                    callDisabled={call.phase !== 'idle'}
                  />
                ))}
              </ul>
              {history.hasNextPage && (
                <Button
                  variant="ghost"
                  className="mt-2 w-full"
                  onClick={() => void history.fetchNextPage()}
                  loading={history.isFetchingNextPage}
                  leftIcon={<LoaderCircle className="h-4 w-4" aria-hidden="true" />}
                >
                  Load earlier calls
                </Button>
              )}
            </>
          )}
        </section>

        {contactAction && (
          <CallContactModal
            action={contactAction}
            favorites={favorites}
            onClose={() => setContactAction(null)}
            onSaveFavorites={saveFavorites}
          />
        )}
      </div>
    </aside>
  );
}
