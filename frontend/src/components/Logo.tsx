import { cn } from '@/lib/cn';

export function LogoMark({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex h-9 w-9 items-center justify-center rounded-xl bg-brand shadow-soft', className)}>
      <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
        <path
          d="M4 7.5A3.5 3.5 0 0 1 7.5 4h9A3.5 3.5 0 0 1 20 7.5v6a3.5 3.5 0 0 1-3.5 3.5H11l-4.6 3.6c-.7.5-1.4 0-1.4-.8V17.1A3.5 3.5 0 0 1 4 13.5z"
          fill="white"
        />
      </svg>
    </span>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark />
      <span className="text-lg font-bold tracking-tight">Relay</span>
    </span>
  );
}
