import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Download, X } from 'lucide-react';
import type { Attachment } from '@/types';

export function Lightbox({ attachment, onClose }: { attachment: Attachment | null; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const open = !!attachment;

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
      if (e.key === 'Tab') {
        // Two controls only: keep focus inside.
        const nodes = Array.from(document.querySelectorAll<HTMLElement>('[data-lightbox-focusable]'));
        if (nodes.length === 0) return;
        const idx = nodes.indexOf(document.activeElement as HTMLElement);
        e.preventDefault();
        const next = e.shiftKey ? (idx <= 0 ? nodes.length - 1 : idx - 1) : (idx + 1) % nodes.length;
        nodes[next]?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      previous?.focus?.();
    };
  }, [open]);

  if (!attachment) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex animate-fade-in flex-col bg-black/90"
      role="dialog"
      aria-modal="true"
      aria-label={`Image: ${attachment.name}`}
      onClick={onClose}
    >
      <div className="flex items-center gap-3 p-3 text-white" onClick={(e) => e.stopPropagation()}>
        <p className="min-w-0 flex-1 truncate text-sm">{attachment.name}</p>
        <a
          href={attachment.url}
          download={attachment.name}
          target="_blank"
          rel="noopener noreferrer"
          data-lightbox-focusable
          className="rounded-lg p-2 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          aria-label="Download image"
        >
          <Download className="h-5 w-5" aria-hidden="true" />
        </a>
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          data-lightbox-focusable
          className="rounded-lg p-2 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          aria-label="Close image"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center p-4">
        <img
          src={attachment.url}
          alt={attachment.name}
          className="max-h-full max-w-full animate-pop-in rounded-lg object-contain shadow-pop"
          onClick={(e) => e.stopPropagation()}
        />
      </div>
    </div>,
    document.body,
  );
}
