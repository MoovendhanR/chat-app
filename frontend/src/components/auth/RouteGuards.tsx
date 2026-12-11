import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useMe } from '@/hooks/useAuth';
import { FullScreenLoader } from '@/components/FullScreenLoader';
import { EmptyState, Button } from '@/components/ui';
import { WifiOff } from 'lucide-react';
import { SocketProvider } from '@/providers/SocketProvider';

function BootstrapError({ retry }: { retry: () => void }) {
  return (
    <div className="flex h-full items-center justify-center">
      <EmptyState
        icon={<WifiOff className="h-6 w-6" />}
        title="Can't reach Relay"
        description="The server didn't respond. Check your connection and try again."
        action={<Button onClick={retry}>Try again</Button>}
      />
    </div>
  );
}

export function ProtectedRoute() {
  const { data: user, isPending, isError, refetch } = useMe();
  const location = useLocation();

  if (isPending) return <FullScreenLoader />;
  if (isError) return <BootstrapError retry={() => void refetch()} />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;

  return (
    <SocketProvider>
      <Outlet />
    </SocketProvider>
  );
}

export function PublicOnlyRoute() {
  const { data: user, isPending } = useMe();
  const location = useLocation();
  if (isPending) return <FullScreenLoader />;
  if (user) {
    const from = (location.state as { from?: string } | null)?.from;
    return <Navigate to={from && from.startsWith('/') ? from : '/'} replace />;
  }
  return <Outlet />;
}
