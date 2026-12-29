import { memo } from 'react';
import { AlertCircle, Check, CheckCheck, Clock, Download, FileText } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Avatar } from '@/components/ui';
import { formatFileSize, formatMessageTime, isImage } from '@/lib/format';
import { isReadByAllOthers, type TimelineItem } from '@/lib/timeline';
import { linkify } from '@/lib/linkify';
import { splitSearchHighlight } from '@/lib/chatSearch';
import { parseSticker } from '@/lib/stickers';
import type { Attachment, ClientMessage } from '@/types';

type Props = {
  item: Extract<TimelineItem, { kind: 'message' }>;
  isGroup: boolean;
  participantIds: string[];
  onOpenImage: (a: Attachment) => void;
  onMediaLoad: () => void;
  onRetry: (m: ClientMessage) => void;
  onDiscard: (m: ClientMessage) => void;
  searchMatch: boolean;
  activeSearchMatch: boolean;
  searchQuery: string;
};

function Status({ message, participantIds }: { message: ClientMessage; participantIds: string[] }) {
  if (message.pending) return <Clock className="h-3.5 w-3.5" aria-label="Sending" role="img" />;
  if (message.failed) return <AlertCircle className="h-3.5 w-3.5 text-danger" aria-label="Failed to send" role="img" />;
  if (isReadByAllOthers(message, participantIds)) {
    return <CheckCheck className="h-3.5 w-3.5 text-sky-300" aria-label="Read" role="img" data-testid="tick-read" />;
  }
  return <Check className="h-3.5 w-3.5" aria-label="Sent" role="img" data-testid="tick-sent" />;
}

export const MessageBubble = memo(function MessageBubble({
  item,
  isGroup,
  participantIds,
  onOpenImage,
  onMediaLoad,
  onRetry,
  onDiscard,
  searchMatch,
  activeSearchMatch,
  searchQuery,
}: Props) {
  const { message, isOwn, isFirstInGroup, isLastInGroup } = item;
  const images = message.attachments.filter((a) => isImage(a.mimeType));
  const files = message.attachments.filter((a) => !isImage(a.mimeType));
  const hasText = message.text.trim().length > 0;
  const sticker = parseSticker(message.text);
  const showAvatarColumn = isGroup && !isOwn;

  return (
    <li
      className={cn(
        'flex items-end gap-2',
        isFirstInGroup ? 'mt-3' : 'mt-0.5',
        isOwn ? 'justify-end' : 'justify-start',
        searchMatch && 'rounded-2xl ring-1 ring-accent/30',
        activeSearchMatch && 'ring-2 ring-accent',
      )}
      data-search-match-active={activeSearchMatch ? 'true' : undefined}
      aria-current={activeSearchMatch ? 'true' : undefined}
    >
      {showAvatarColumn &&
        (isLastInGroup ? (
          <Avatar name={message.sender.fullName} src={message.sender.avatarUrl} size="sm" />
        ) : (
          <span className="w-8 shrink-0" aria-hidden="true" />
        ))}

      <div className={cn('flex max-w-[85%] flex-col sm:max-w-[70%]', isOwn ? 'items-end' : 'items-start')}>
        {isGroup && !isOwn && isFirstInGroup && (
          <span className="mb-1 ml-3 text-xs font-medium text-accent">{message.sender.fullName}</span>
        )}

        <div
          className={cn(
            'relative overflow-hidden rounded-2xl text-[14.5px] leading-relaxed shadow-sm',
            isOwn ? 'bg-brand text-accent-fg' : 'bg-surface text-fg ring-1 ring-border/60',
            isOwn && isLastInGroup && 'rounded-br-md',
            !isOwn && isLastInGroup && 'rounded-bl-md',
            message.pending && 'opacity-80',
            message.failed && 'ring-2 ring-danger/60',
          )}
        >
          {images.length > 0 && (
            <div className={cn('grid gap-0.5', images.length > 1 && 'grid-cols-2', hasText || files.length ? '' : '')}>
              {images.map((img) => (
                <button
                  key={img.url}
                  type="button"
                  onClick={() => onOpenImage(img)}
                  className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white"
                  aria-label={`Open image ${img.name}`}
                >
                  <img
                    src={img.url}
                    alt={img.name}
                    loading="lazy"
                    onLoad={onMediaLoad}
                    className={cn('max-h-72 w-full bg-black/5 object-cover', images.length > 1 ? 'aspect-square' : 'min-w-[160px]')}
                  />
                </button>
              ))}
            </div>
          )}

          {files.length > 0 && (
            <div className="space-y-1.5 p-2">
              {files.map((f) => (
                <a
                  key={f.url}
                  href={f.url}
                  download={f.name}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn(
                    'flex items-center gap-2.5 rounded-xl px-2.5 py-2 transition focus-visible:outline-none focus-visible:ring-2',
                    isOwn ? 'bg-white/15 hover:bg-white/25 focus-visible:ring-white' : 'bg-surface-2 hover:bg-border/60 focus-visible:ring-accent',
                  )}
                >
                  <FileText className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{f.name}</span>
                    <span className={cn('block text-[11px]', isOwn ? 'text-white/70' : 'text-muted')}>{formatFileSize(f.size)}</span>
                  </span>
                  <Download className="h-4 w-4 shrink-0 opacity-70" aria-label="Download" role="img" />
                </a>
              ))}
            </div>
          )}

          <div className={cn('flex flex-wrap items-end gap-x-2 px-3', hasText ? 'py-1.5' : 'pb-1.5 pt-0.5')}>
            {sticker ? (
              <span className="flex min-h-24 min-w-24 items-center justify-center text-7xl" role="img" aria-label={`${sticker.label} sticker`}>
                {sticker.emoji}
              </span>
            ) : hasText && (
              <p className="min-w-0 whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                {searchQuery.trim()
                  ? splitSearchHighlight(message.text, searchQuery).map((segment, index) =>
                      segment.matched ? (
                        <mark
                          key={`${segment.text}-${index}`}
                          className="rounded-sm bg-amber-300 px-0.5 text-slate-950"
                        >
                          {segment.text}
                        </mark>
                      ) : (
                        <span key={`${segment.text}-${index}`}>{segment.text}</span>
                      ),
                    )
                  : linkify(message.text, cn('underline underline-offset-2', isOwn ? 'text-white' : 'text-accent'))}
              </p>
            )}
            <span
              className={cn(
                'ml-auto flex shrink-0 translate-y-0.5 items-center gap-1 text-[10.5px] tabular-nums',
                isOwn ? 'text-white/75' : 'text-muted',
              )}
            >
              <time dateTime={message.createdAt}>{formatMessageTime(message.createdAt)}</time>
              {isOwn && <Status message={message} participantIds={participantIds} />}
            </span>
          </div>
        </div>

        {message.failed && (
          <div className="mt-1 flex gap-3 text-xs">
            <span className="text-danger">Not sent.</span>
            <button type="button" className="font-medium text-accent hover:underline" onClick={() => onRetry(message)}>
              Retry
            </button>
            <button type="button" className="text-muted hover:underline" onClick={() => onDiscard(message)}>
              Delete
            </button>
          </div>
        )}
      </div>
    </li>
  );
});
