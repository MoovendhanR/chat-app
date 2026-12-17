import { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { FileText, ImageIcon, Laugh, Paperclip, SendHorizontal, Sticker, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { cn } from '@/lib/cn';
import { Button } from '@/components/ui';
import { uploadFile, errorMessage } from '@/lib/api';
import { ACCEPTED_UPLOADS, MAX_MESSAGE_LENGTH, MAX_UPLOAD_BYTES, TYPING_IDLE_MS, TYPING_THROTTLE_MS } from '@/lib/constants';
import { formatFileSize } from '@/lib/format';
import { STICKERS, stickerToken } from '@/lib/stickers';
import { useSocket } from '@/providers/socketContext';
import type { Attachment } from '@/types';

const MAX_FILES = 5;
const MAX_TEXTAREA_PX = 180;
const EMOJIS = ['😀', '😂', '🥰', '😍', '😎', '🤔', '👍', '👏', '🎉', '❤️', '🔥', '✨'];

type PendingUpload = {
  id: string;
  file: File;
  previewUrl?: string;
  progress: number;
  attachment?: Attachment;
  error?: string;
  controller: AbortController;
};

export type ComposerHandle = { focus: () => void };

type Props = {
  conversationId: string;
  value: string;
  onChange: (v: string) => void;
  onSend: (text: string, attachments: Attachment[]) => void;
  sending: boolean;
};

/** Emits typing start (throttled) and stop (after idle / on send / on unmount). */
function useTypingEmitter(conversationId: string) {
  const socket = useSocket();
  const typing = useRef(false);
  const lastStart = useRef(0);
  const idleTimer = useRef<ReturnType<typeof setTimeout>>();

  const stop = useCallback(() => {
    clearTimeout(idleTimer.current);
    if (typing.current) {
      typing.current = false;
      socket?.emit('typing', { conversationId, isTyping: false });
    }
  }, [socket, conversationId]);

  const ping = useCallback(() => {
    const now = Date.now();
    if (!typing.current || now - lastStart.current > TYPING_THROTTLE_MS) {
      typing.current = true;
      lastStart.current = now;
      socket?.emit('typing', { conversationId, isTyping: true });
    }
    clearTimeout(idleTimer.current);
    idleTimer.current = setTimeout(stop, TYPING_IDLE_MS);
  }, [socket, conversationId, stop]);

  useEffect(() => stop, [stop]);
  return { ping, stop };
}

export const Composer = forwardRef<ComposerHandle, Props>(function Composer(
  { conversationId, value, onChange, onSend, sending },
  ref,
) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploads, setUploads] = useState<PendingUpload[]>([]);
  const [picker, setPicker] = useState<'emoji' | 'sticker' | null>(null);
  const uploadsRef = useRef(uploads);
  uploadsRef.current = uploads;
  const { ping, stop } = useTypingEmitter(conversationId);

  useImperativeHandle(ref, () => ({ focus: () => textareaRef.current?.focus() }), []);

  // Auto-grow the textarea up to a max height.
  useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, MAX_TEXTAREA_PX)}px`;
  }, [value]);

  // Revoke previews and abort in-flight uploads on unmount.
  useEffect(
    () => () => {
      uploadsRef.current.forEach((u) => {
        u.controller.abort();
        if (u.previewUrl) URL.revokeObjectURL(u.previewUrl);
      });
    },
    [],
  );

  const patchUpload = (id: string, patch: Partial<PendingUpload>) =>
    setUploads((list) => list.map((u) => (u.id === id ? { ...u, ...patch } : u)));

  const addFiles = (files: FileList | File[]) => {
    const incoming = Array.from(files);
    const room = MAX_FILES - uploadsRef.current.length;
    if (incoming.length > room) toast.error(`You can attach up to ${MAX_FILES} files per message.`);
    for (const file of incoming.slice(0, Math.max(0, room))) {
      if (file.size > MAX_UPLOAD_BYTES) {
        toast.error(`${file.name} is larger than 10 MB.`);
        continue;
      }
      const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const controller = new AbortController();
      const previewUrl = file.type.startsWith('image/') ? URL.createObjectURL(file) : undefined;
      setUploads((list) => [...list, { id, file, previewUrl, progress: 0, controller }]);
      uploadFile(file, (p) => patchUpload(id, { progress: p }), controller.signal)
        .then((attachment) => patchUpload(id, { attachment, progress: 1 }))
        .catch((e: unknown) => {
          if (e instanceof DOMException && e.name === 'AbortError') return;
          patchUpload(id, { error: errorMessage(e, 'Upload failed') });
          toast.error(`${file.name}: ${errorMessage(e, 'upload failed')}`);
        });
    }
  };

  const removeUpload = (id: string) => {
    setUploads((list) => {
      const target = list.find((u) => u.id === id);
      target?.controller.abort();
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return list.filter((u) => u.id !== id);
    });
    textareaRef.current?.focus();
  };

  const uploading = uploads.some((u) => !u.attachment && !u.error);
  const ready = uploads.filter((u) => u.attachment).map((u) => u.attachment!);
  const text = value.trim();
  const tooLong = value.length > MAX_MESSAGE_LENGTH;
  const canSend = !sending && !uploading && !tooLong && (text.length > 0 || ready.length > 0);

  const submit = () => {
    if (!canSend) return;
    onSend(text, ready);
    onChange('');
    uploads.forEach((u) => u.previewUrl && URL.revokeObjectURL(u.previewUrl));
    setUploads([]);
    stop();
    textareaRef.current?.focus();
  };

  const insertEmoji = (emoji: string) => {
    const el = textareaRef.current;
    const start = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? value.length;
    const next = `${value.slice(0, start)}${emoji}${value.slice(end)}`;
    onChange(next);
    setPicker(null);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(start + emoji.length, start + emoji.length);
    });
  };

  const sendSticker = (id: (typeof STICKERS)[number]['id']) => {
    onSend(stickerToken(id), []);
    onChange('');
    setPicker(null);
    stop();
    textareaRef.current?.focus();
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
    }
  };

  return (
    <form
      className="px-3 pb-3 pt-2 sm:px-4"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files);
      }}
    >
      {uploads.length > 0 && (
        <ul className="mb-2 flex flex-wrap gap-2" aria-label="Attachments">
          {uploads.map((u) => {
            const done = !!u.attachment;
            return (
              <li
                key={u.id}
                className={cn(
                  'relative flex max-w-[240px] items-center gap-2 overflow-hidden rounded-xl border bg-surface py-1.5 pl-1.5 pr-8 text-xs',
                  u.error ? 'border-danger/50' : 'border-border',
                )}
              >
                {u.previewUrl ? (
                  <img src={u.previewUrl} alt="" className="h-9 w-9 rounded-lg object-cover" />
                ) : (
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-surface-2 text-muted">
                    <FileText className="h-4 w-4" aria-hidden="true" />
                  </span>
                )}
                <span className="min-w-0">
                  <span className="block truncate font-medium">{u.file.name}</span>
                  <span className={cn('block', u.error ? 'text-danger' : 'text-muted')}>
                    {u.error ? 'Upload failed' : done ? formatFileSize(u.file.size) : `Uploading ${Math.round(u.progress * 100)}%`}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => removeUpload(u.id)}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted hover:bg-surface-2 hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  aria-label={`Remove ${u.file.name}`}
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                {!done && !u.error && (
                  <span
                    className="absolute bottom-0 left-0 h-0.5 bg-brand transition-[width]"
                    style={{ width: `${Math.round(u.progress * 100)}%` }}
                    role="progressbar"
                    aria-label={`Uploading ${u.file.name}`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(u.progress * 100)}
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}

      <div className="relative flex items-end gap-2 rounded-2xl border border-border bg-surface p-1.5 shadow-soft transition focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/25">
        <input
          ref={fileRef}
          type="file"
          multiple
          accept={ACCEPTED_UPLOADS}
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            if (e.target.files) addFiles(e.target.files);
            e.target.value = '';
          }}
        />
        <Button
          variant="ghost"
          size="icon"
          onClick={() => fileRef.current?.click()}
          aria-label="Attach files"
          title="Attach files (max 10 MB each)"
          disabled={uploads.length >= MAX_FILES}
        >
          {uploads.some((u) => u.previewUrl) ? (
            <ImageIcon className="h-5 w-5" aria-hidden="true" />
          ) : (
            <Paperclip className="h-5 w-5" aria-hidden="true" />
          )}
        </Button>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setPicker((current) => (current === 'emoji' ? null : 'emoji'))}
          aria-label="Choose emoji"
          aria-expanded={picker === 'emoji'}
          title="Emoji"
        >
          <Laugh className="h-5 w-5" aria-hidden="true" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setPicker((current) => (current === 'sticker' ? null : 'sticker'))}
          aria-label="Choose sticker"
          aria-expanded={picker === 'sticker'}
          title="Sticker"
        >
          <Sticker className="h-5 w-5" aria-hidden="true" />
        </Button>
        <label htmlFor={`composer-${conversationId}`} className="sr-only">
          Message
        </label>
        <textarea
          id={`composer-${conversationId}`}
          ref={textareaRef}
          rows={1}
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            if (e.target.value.trim()) ping();
            else stop();
          }}
          onKeyDown={onKeyDown}
          onBlur={stop}
          onPaste={(e) => {
            if (e.clipboardData.files.length) {
              e.preventDefault();
              addFiles(e.clipboardData.files);
            }
          }}
          placeholder="Write a message…"
          aria-describedby={tooLong ? `composer-${conversationId}-err` : undefined}
          className="max-h-[180px] min-h-[40px] flex-1 resize-none bg-transparent px-1 py-2.5 text-[14.5px] leading-5 text-fg placeholder:text-muted/70 focus:outline-none"
          autoFocus={typeof window !== 'undefined' && window.matchMedia?.('(min-width: 768px)').matches}
        />
        <Button type="submit" size="icon" disabled={!canSend} loading={sending} aria-label="Send message" title="Send (Enter)">
          {!sending && <SendHorizontal className="h-5 w-5" aria-hidden="true" />}
        </Button>
        {picker && (
          <div
            className="absolute bottom-[calc(100%+0.5rem)] left-0 z-20 w-[min(320px,calc(100vw-2rem))] rounded-2xl border border-border bg-surface p-3 shadow-pop animate-pop-in"
            role="dialog"
            aria-label={picker === 'emoji' ? 'Emoji picker' : 'Sticker picker'}
          >
            {picker === 'emoji' ? (
              <div className="grid grid-cols-6 gap-1">
                {EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => insertEmoji(emoji)}
                    className="flex h-10 items-center justify-center rounded-lg text-xl hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    aria-label={`Insert ${emoji}`}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                {STICKERS.map((sticker) => (
                  <button
                    key={sticker.id}
                    type="button"
                    onClick={() => sendSticker(sticker.id)}
                    className="flex flex-col items-center gap-1 rounded-xl p-2 hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    aria-label={`Send ${sticker.label} sticker`}
                  >
                    <span className="text-4xl" aria-hidden="true">{sticker.emoji}</span>
                    <span className="text-xs text-muted">{sticker.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
      <div className="mt-1 flex justify-between px-2 text-[11px] text-muted">
        <span className="hidden sm:inline">
          <kbd className="font-sans font-semibold">Enter</kbd> to send · <kbd className="font-sans font-semibold">Shift + Enter</kbd> for a new line
        </span>
        {value.length > MAX_MESSAGE_LENGTH - 200 && (
          <span id={`composer-${conversationId}-err`} className={cn('ml-auto', tooLong && 'font-medium text-danger')}>
            {value.length}/{MAX_MESSAGE_LENGTH}
          </span>
        )}
      </div>
    </form>
  );
});
