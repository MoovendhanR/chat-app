import type { ReactNode } from 'react';

const URL_RE = /\bhttps?:\/\/[^\s<>"']+[^\s<>"'.,;:!?)\]]/gi;

/** Splits plain text into strings and safe <a> elements (never injects HTML). */
export function linkify(text: string, linkClassName: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(URL_RE)) {
    const start = match.index ?? 0;
    if (start > last) out.push(text.slice(last, start));
    const href = match[0];
    out.push(
      <a key={start} href={href} target="_blank" rel="noopener noreferrer nofollow" className={linkClassName}>
        {href}
      </a>,
    );
    last = start + href.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}
