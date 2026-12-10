import { LogoMark } from './Logo';
import { Spinner } from './ui';

export function FullScreenLoader({ label = 'Loading Relay' }: { label?: string }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-5 bg-bg" aria-busy="true">
      <LogoMark className="h-12 w-12 animate-pulse rounded-2xl" />
      <Spinner className="text-muted" label={label} />
    </div>
  );
}
