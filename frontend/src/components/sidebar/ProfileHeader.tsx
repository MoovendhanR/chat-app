import { useState } from 'react';
import { Link } from 'react-router-dom';
import { LogOut, Phone, Settings } from 'lucide-react';
import { Avatar, Button } from '@/components/ui';
import { ThemeToggle } from '@/components/ThemeToggle';
import { LogoMark } from '@/components/Logo';
import { useCurrentUser, useLogout } from '@/hooks/useAuth';
import { EditProfileModal } from './EditProfileModal';

export function ProfileHeader() {
  const me = useCurrentUser();
  const logout = useLogout();
  const [editOpen, setEditOpen] = useState(false);

  return (
    <header className="flex items-center gap-3 px-4 pb-3 pt-4 md:hidden">
      <button
        type="button"
        onClick={() => setEditOpen(true)}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-xl p-1 text-left transition hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        aria-label="Edit profile"
      >
        <Avatar name={me.fullName} src={me.avatarUrl} size="md" />
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold">{me.fullName}</span>
          <span className="block truncate text-xs text-muted">@{me.username}</span>
        </span>
      </button>
      <div className="flex items-center gap-0.5">
        <LogoMark className="mr-1 hidden h-7 w-7 rounded-lg xl:inline-flex" />
        <Link
          to="/calls"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted transition hover:bg-surface-2 hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          aria-label="Call history"
          title="Call history"
        >
          <Phone className="h-4 w-4" aria-hidden="true" />
        </Link>
        <ThemeToggle />
        <Button variant="ghost" size="icon-sm" onClick={() => setEditOpen(true)} aria-label="Settings" title="Settings">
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
      </div>
      <EditProfileModal open={editOpen} onClose={() => setEditOpen(false)} />
    </header>
  );
}
