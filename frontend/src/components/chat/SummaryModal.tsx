import { useEffect } from 'react';
import { RefreshCw, Sparkles } from 'lucide-react';
import { Button, Modal, Skeleton } from '@/components/ui';
import { FormAlert } from '@/components/auth/FormAlert';
import { useSummary } from '@/hooks/useAi';
import { errorMessage, isApiError } from '@/lib/api';

export function SummaryModal({ conversationId, open, onClose }: { conversationId: string; open: boolean; onClose: () => void }) {
  const summary = useSummary();
  const { mutate, reset } = summary;

  useEffect(() => {
    if (open) mutate(conversationId);
    else reset();
  }, [open, conversationId, mutate, reset]);

  const unavailable = isApiError(summary.error) && summary.error.status === 503;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Conversation summary"
      description="Generated from the most recent messages."
      footer={
        <>
          {!unavailable && (
            <Button
              variant="ghost"
              onClick={() => mutate(conversationId)}
              disabled={summary.isPending}
              leftIcon={<RefreshCw className="h-4 w-4" aria-hidden="true" />}
            >
              Regenerate
            </Button>
          )}
          <Button onClick={onClose}>Done</Button>
        </>
      }
    >
      <div aria-live="polite" aria-busy={summary.isPending}>
        {summary.isPending && (
          <div className="space-y-2.5">
            <p className="flex items-center gap-2 text-sm text-muted">
              <Sparkles className="h-4 w-4 animate-pulse text-accent" aria-hidden="true" /> Reading the conversation…
            </p>
            <Skeleton className="h-3.5 w-full" />
            <Skeleton className="h-3.5 w-11/12" />
            <Skeleton className="h-3.5 w-4/5" />
            <Skeleton className="h-3.5 w-2/3" />
          </div>
        )}
        {summary.isError && (
          <FormAlert>
            {unavailable ? 'AI features are unavailable right now. Please try again later.' : errorMessage(summary.error)}
          </FormAlert>
        )}
        {summary.data && (
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-fg">{summary.data.summary || 'Nothing to summarize yet.'}</p>
        )}
      </div>
    </Modal>
  );
}
