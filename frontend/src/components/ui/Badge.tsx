import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

type Variant = 'accent' | 'neutral' | 'success' | 'danger';

const variants: Record<Variant, string> = {
  accent: 'bg-brand text-accent-fg',
  neutral: 'bg-surface-2 text-muted',
  success: 'bg-success/15 text-success',
  danger: 'bg-danger/15 text-danger',
};

export function Badge({ variant = 'accent', className, ...rest }: HTMLAttributes<HTMLSpanElement> & { variant?: Variant }) {
  return (
    <span
      className={cn(
        'inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold leading-none',
        variants[variant],
        className,
      )}
      {...rest}
    />
  );
}
