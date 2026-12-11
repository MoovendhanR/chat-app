import { useState } from 'react';
import { Users } from 'lucide-react';
import { cn } from '@/lib/cn';
import { getInitials } from '@/lib/format';

type Size = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

const sizes: Record<Size, { box: string; text: string; dot: string }> = {
  xs: { box: 'h-6 w-6', text: 'text-[10px]', dot: 'h-2 w-2' },
  sm: { box: 'h-8 w-8', text: 'text-xs', dot: 'h-2.5 w-2.5' },
  md: { box: 'h-10 w-10', text: 'text-sm', dot: 'h-3 w-3' },
  lg: { box: 'h-12 w-12', text: 'text-base', dot: 'h-3.5 w-3.5' },
  xl: { box: 'h-20 w-20', text: 'text-2xl', dot: 'h-4 w-4' },
};

// Deterministic, pleasant gradient per name so initials avatars are distinguishable.
const palettes = [
  'from-indigo-500 to-violet-500',
  'from-sky-500 to-indigo-500',
  'from-emerald-500 to-teal-500',
  'from-amber-500 to-orange-500',
  'from-rose-500 to-pink-500',
  'from-fuchsia-500 to-purple-500',
  'from-cyan-500 to-blue-500',
];

function paletteFor(seed: string) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) | 0;
  return palettes[Math.abs(h) % palettes.length];
}

export type AvatarProps = {
  name: string;
  src?: string;
  size?: Size;
  online?: boolean;
  /** Render a group icon instead of initials. */
  group?: boolean;
  className?: string;
};

export function Avatar({ name, src, size = 'md', online, group = false, className }: AvatarProps) {
  const [broken, setBroken] = useState(false);
  const s = sizes[size];
  const showImage = !!src && !broken;

  return (
    <span className={cn('relative inline-flex shrink-0', className)}>
      <span
        className={cn(
          'inline-flex items-center justify-center overflow-hidden rounded-full bg-gradient-to-br font-semibold text-white',
          s.box,
          s.text,
          !showImage && paletteFor(name),
        )}
      >
        {showImage ? (
          <img src={src} alt="" className="h-full w-full object-cover" onError={() => setBroken(true)} />
        ) : group ? (
          <Users className="h-1/2 w-1/2" aria-hidden="true" />
        ) : (
          <span aria-hidden="true">{getInitials(name)}</span>
        )}
        <span className="sr-only">{name}</span>
      </span>
      {online !== undefined && (
        <span
          data-testid="presence-dot"
          className={cn(
            'absolute bottom-0 right-0 rounded-full ring-2 ring-surface',
            s.dot,
            online ? 'bg-success' : 'hidden',
          )}
          aria-label={online ? 'Online' : undefined}
          role={online ? 'img' : undefined}
        />
      )}
    </span>
  );
}
