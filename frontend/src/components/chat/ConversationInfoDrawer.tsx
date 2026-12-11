import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, LogOut, Pencil, UserMinus, UserPlus, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { Avatar, Badge, Button, Input, Modal } from '@/components/ui';
import { UserPicker } from '@/components/sidebar/UserPicker';
import { useCurrentUser } from '@/hooks/useAuth';
import { useAddMembers, useRemoveMember, useRenameGroup } from '@/hooks/useConversations';
import { useRealtimeStore } from '@/stores/realtime';
import { errorMessage } from '@/lib/api';
import { formatLastSeen, getConversationTitle, getOtherParticipant } from '@/lib/format';
import type { Conversation, PublicUser } from '@/types';

type Props = { conversation: Conversation; open: boolean; onClose: () => void };

export function ConversationInfoDrawer({ conversation, open, onClose }: Props) {
  const me = useCurrentUser();
  const isGroup = conversation.type === 'group';
  const title = getConversationTitle(conversation, me._id);
  return (
    <Modal open={open} onClose={onClose} title={isGroup ? 'Group info' : 'Contact info'} variant="drawer">
      {isGroup ? (
        <GroupInfo conversation={conversation} me={me} title={title} onLeft={onClose} />
      ) : (
        <DirectInfo conversation={conversation} meId={me._id} />
      )}
    </Modal>
  );
}

function DirectInfo({ conversation, meId }: { conversation: Conversation; meId: string }) {
  const other = getOtherParticipant(conversation, meId);
  const online = useRealtimeStore((s) => (other ? s.online.has(other._id) : false));
  const lastSeen = useRealtimeStore((s) => (other ? s.lastSeen[other._id] : undefined));
  if (!other) return null;
  return (
    <div className="flex flex-col items-center text-center">
      <Avatar name={other.fullName} src={other.avatarUrl} size="xl" online={online} />
      <h3 className="mt-3 text-lg font-semibold">{other.fullName}</h3>
      <p className="text-sm text-muted">@{other.username}</p>
      <p className="mt-1 text-xs text-muted">{online ? 'Online' : formatLastSeen(lastSeen ?? other.lastSeen)}</p>
      {other.bio && <p className="mt-5 w-full rounded-xl bg-surface-2 p-3 text-left text-sm">{other.bio}</p>}
    </div>
  );
}

function GroupInfo({ conversation, me, title, onLeft }: { conversation: Conversation; me: PublicUser; title: string; onLeft: () => void }) {
  const navigate = useNavigate();
  const isAdmin = conversation.admins.includes(me._id);
  const online = useRealtimeStore((s) => s.online);
  const rename = useRenameGroup(conversation._id);
  const addMembers = useAddMembers(conversation._id);
  const removeMember = useRemoveMember(conversation._id, me._id);

  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(conversation.name ?? '');
  const [adding, setAdding] = useState(false);
  const [toAdd, setToAdd] = useState<PublicUser[]>([]);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);

  useEffect(() => setName(conversation.name ?? ''), [conversation.name]);

  const submitRename = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || trimmed === conversation.name) return setEditing(false);
    rename.mutate(trimmed, {
      onSuccess: () => {
        setEditing(false);
        toast.success('Group renamed');
      },
      onError: (err) => toast.error(errorMessage(err)),
    });
  };

  const submitAdd = () => {
    if (toAdd.length === 0) return;
    addMembers.mutate(
      toAdd.map((u) => u._id),
      {
        onSuccess: () => {
          toast.success(`Added ${toAdd.length} member${toAdd.length === 1 ? '' : 's'}`);
          setToAdd([]);
          setAdding(false);
        },
        onError: (err) => toast.error(errorMessage(err)),
      },
    );
  };

  const remove = (u: PublicUser) =>
    removeMember.mutate(u._id, {
      onSuccess: () => {
        setConfirmRemoveId(null);
        toast.success(`Removed ${u.fullName}`);
      },
      onError: (err) => toast.error(errorMessage(err)),
    });

  const leave = () => {
    // We navigate away ourselves; stop the socket handler from also toasting "removed".
    useRealtimeStore.getState().setActiveConversation(null);
    removeMember.mutate(me._id, {
      onSuccess: () => {
        toast.success(`You left ${title}`);
        onLeft();
        navigate('/', { replace: true });
      },
      onError: (err) => {
        useRealtimeStore.getState().setActiveConversation(conversation._id);
        toast.error(errorMessage(err));
      },
    });
  };

  const members = [...conversation.participants].sort((a, b) => {
    if (a._id === me._id) return -1;
    if (b._id === me._id) return 1;
    const aAdmin = conversation.admins.includes(a._id) ? 0 : 1;
    const bAdmin = conversation.admins.includes(b._id) ? 0 : 1;
    return aAdmin - bAdmin || a.fullName.localeCompare(b.fullName);
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col items-center text-center">
        <Avatar name={title} group size="xl" />
        {editing ? (
          <form onSubmit={submitRename} className="mt-3 flex w-full items-center gap-1.5">
            <Input
              aria-label="Group name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={50}
              containerClassName="flex-1"
              autoFocus
            />
            <Button type="submit" size="icon" loading={rename.isPending} aria-label="Save name">
              {!rename.isPending && <Check className="h-4 w-4" aria-hidden="true" />}
            </Button>
            <Button variant="ghost" size="icon" onClick={() => setEditing(false)} aria-label="Cancel rename">
              <X className="h-4 w-4" aria-hidden="true" />
            </Button>
          </form>
        ) : (
          <div className="mt-3 flex items-center gap-1">
            <h3 className="text-lg font-semibold">{title}</h3>
            {isAdmin && (
              <Button variant="ghost" size="icon-sm" onClick={() => setEditing(true)} aria-label="Rename group">
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            )}
          </div>
        )}
        <p className="text-sm text-muted">{conversation.participants.length} members</p>
      </div>

      <section aria-labelledby="members-heading">
        <div className="mb-2 flex items-center justify-between">
          <h4 id="members-heading" className="text-xs font-semibold uppercase tracking-wide text-muted">
            Members
          </h4>
          {isAdmin && !adding && (
            <Button variant="ghost" size="sm" onClick={() => setAdding(true)} leftIcon={<UserPlus className="h-4 w-4" aria-hidden="true" />}>
              Add
            </Button>
          )}
        </div>

        {adding && (
          <div className="mb-4 space-y-3 rounded-xl border border-border p-3">
            <UserPicker
              selected={toAdd}
              onChange={setToAdd}
              excludeIds={conversation.participants.map((p) => p._id)}
              label="Add members"
            />
            <div className="flex justify-end gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setAdding(false);
                  setToAdd([]);
                }}
              >
                Cancel
              </Button>
              <Button size="sm" onClick={submitAdd} disabled={toAdd.length === 0} loading={addMembers.isPending}>
                Add {toAdd.length > 0 ? toAdd.length : ''}
              </Button>
            </div>
          </div>
        )}

        <ul className="space-y-0.5">
          {members.map((u) => {
            const isMe = u._id === me._id;
            const memberIsAdmin = conversation.admins.includes(u._id);
            return (
              <li key={u._id} className="group flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-surface-2">
                <Avatar name={u.fullName} src={u.avatarUrl} size="sm" online={isMe ? undefined : online.has(u._id)} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">
                    {u.fullName}
                    {isMe && <span className="text-muted"> (you)</span>}
                  </span>
                  <span className="block truncate text-xs text-muted">@{u.username}</span>
                </span>
                {memberIsAdmin && <Badge variant="neutral">Admin</Badge>}
                {isAdmin && !isMe && confirmRemoveId === u._id && (
                  <span className="flex items-center gap-1">
                    <Button variant="ghost" size="sm" onClick={() => setConfirmRemoveId(null)}>
                      Cancel
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={() => remove(u)}
                      loading={removeMember.isPending}
                      aria-label={`Confirm removing ${u.fullName}`}
                      autoFocus
                    >
                      Remove
                    </Button>
                  </span>
                )}
                {isAdmin && !isMe && confirmRemoveId !== u._id && (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => setConfirmRemoveId(u._id)}
                    disabled={removeMember.isPending}
                    aria-label={`Remove ${u.fullName}`}
                    title={`Remove ${u.fullName}`}
                    className="hover:text-danger"
                  >
                    <UserMinus className="h-4 w-4" aria-hidden="true" />
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <div className="border-t border-border pt-4">
        {confirmLeave ? (
          <div className="space-y-2 rounded-xl bg-danger/10 p-3">
            <p className="text-sm">Leave “{title}”? You'll stop receiving its messages.</p>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => setConfirmLeave(false)}>
                Cancel
              </Button>
              <Button variant="danger" size="sm" onClick={leave} loading={removeMember.isPending} autoFocus>
                Leave group
              </Button>
            </div>
          </div>
        ) : (
          <Button
            variant="ghost"
            className="w-full justify-start text-danger hover:bg-danger/10 hover:text-danger"
            onClick={() => setConfirmLeave(true)}
            leftIcon={<LogOut className="h-4 w-4" aria-hidden="true" />}
          >
            Leave group
          </Button>
        )}
      </div>
    </div>
  );
}
