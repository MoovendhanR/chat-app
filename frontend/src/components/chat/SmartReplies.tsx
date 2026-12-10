import { useEffect, useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { Spinner } from '@/components/ui';
import { useSmartReplies } from '@/hooks/useAi';
import { errorMessage, isApiError } from '@/lib/api';

export function SmartReplies({ conversationId, onPick }: { conversationId: string; onPick: (text: string) => void }) {
  const replies = useSmartReplies();
  const [dismissed, setDismissed] = useState(false);
  const { reset } = replies;

  useEffect(() => {
    reset();
    setDismissed(false);
  }, [conversationId, reset]);

  const fetchReplies = () => {
    setDismissed(false);
    replies.mutate(conversationId, {
      onError: (e) =>
        toast.error(
          isApiError(e) && e.status === 503 ? 'Smart replies are unavailable right now.' : errorMessage(e, 'Could not get suggestions'),
        ),
    });
  };

  const suggestions = !dismissed ? replies.data?.suggestions ?? [] : [];

  return (
    <div className="flex items-center gap-2 overflow-x-auto px-3 pt-2 sm:px-4" aria-label="Smart replies">
      {suggestions.length === 0 ? (
        <button
          type="button"
          onClick={fetchReplies}
          disabled={replies.isPending}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-dashed border-accent/40 px-3 py-1 text-xs font-medium text-accent transition hover:bg-accent/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-60"
        >
          {replies.isPending ? <Spinner label="Getting suggestions" /> : <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />}
          {replies.isPending ? 'Thinking…' : 'Smart replies'}
        </button>
      ) : (
        <>
          <Sparkles className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
          {suggestions.map((s, i) => (
            <button
              key={`${i}-${s}`}
              type="button"
              onClick={() => {
                onPick(s);
                setDismissed(true);
              }}
              className="shrink-0 animate-pop-in rounded-full bg-accent/10 px-3 py-1 text-xs font-medium text-accent transition hover:bg-accent/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              {s}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setDismissed(true)}
            className="shrink-0 rounded-full p-1 text-muted hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            aria-label="Dismiss suggestions"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </>
      )}
    </div>
  );
}
