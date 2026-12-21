import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { LogOut, MessageSquare, Phone, Settings } from 'lucide-react';
import { Avatar, Button } from '@/components/ui';
import { LogoMark } from '@/components/Logo';
import { ThemeToggle } from '@/components/ThemeToggle';
import { useCurrentUser, useLogout } from '@/hooks/useAuth';
import { cn } from '@/lib/cn';
import { EditProfileModal } from './EditProfileModal';

export function DesktopNavigationRail() {
  const me = useCurrentUser();
  const logout = useLogout();
  const { pathname } = useLocation();
  const [editOpen, setEditOpen] = useState(false);
  const onChats = pathname !== '/calls';
  const onCalls = pathname === '/calls';

  return (
    <nav
      aria-label="Desktop navigation"
      className="hidden h-full w-16 shrink-0 flex-col items-center border-r border-border bg-surface py-3 md:flex"
    >
      <LogoMark className="h-9 w-9 rounded-xl" />
      <div className="mt-5 flex flex-col items-center gap-2">
        <Link
          to="/"
          aria-label="Chats"
          aria-current={onChats ? 'page' : undefined}
          className={cn(
            'flex h-10 w-10 items-center justify-center rounded-xl text-muted transition hover:bg-surface-2 hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
            onChats && 'bg-accent/10 text-accent',
          )}
        >
          <MessageSquare className="h-5 w-5" aria-hidden="true" />
        </Link>
        <Link
          to="/calls"
          aria-label="Call history"
          aria-current={onCalls ? 'page' : undefined}
          className={cn(
            'flex h-10 w-10 items-center justify-center rounded-xl text-muted transition hover:bg-surface-2 hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
            onCalls && 'bg-accent/10 text-accent',
          )}
        >
          <Phone className="h-5 w-5" aria-hidden="true" />
        </Link>
      </div>
      <div className="mt-auto flex flex-col items-center gap-2">
        <ThemeToggle />
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={() => setEditOpen(true)}
          aria-label="Profile settings"
          title="Profile settings"
        >
          <Settings className="h-4 w-4" aria-hidden="true" />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={() => logout.mutate()}
          loading={logout.isPending}
          aria-label="Log out"
          title="Log out"
        >
          {!logout.isPending && <LogOut className="h-4 w-4" aria-hidden="true" />}
        </Button>
        <button
          type="button"
          onClick={() => setEditOpen(true)}
          className="mt-1 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          aria-label="Edit profile"
        >
          <Avatar name={me.fullName} src={me.avatarUrl} size="md" />
        </button>
      </div>
      <EditProfileModal open={editOpen} onClose={() => setEditOpen(false)} />
    </nav>
  );
}
