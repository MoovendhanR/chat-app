import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Button, Input, Modal } from '@/components/ui';
import { FormAlert } from '@/components/auth/FormAlert';
import { useCreateGroup } from '@/hooks/useConversations';
import { errorMessage } from '@/lib/api';
import { UserPicker } from './UserPicker';
import type { PublicUser } from '@/types';

const MIN_OTHERS = 2;

export function NewGroupModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const create = useCreateGroup();
  const [name, setName] = useState('');
  const [members, setMembers] = useState<PublicUser[]>([]);
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    setName('');
    setMembers([]);
    setError(null);
    create.reset();
    onClose();
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return setError('Give your group a name.');
    if (trimmed.length > 50) return setError('Group names can be at most 50 characters.');
    if (members.length < MIN_OTHERS) return setError(`Pick at least ${MIN_OTHERS} people.`);
    setError(null);
    create.mutate(
      { name: trimmed, memberIds: members.map((m) => m._id) },
      {
        onSuccess: (c) => {
          toast.success(`Created “${c.name ?? trimmed}”`);
          close();
          navigate(`/c/${c._id}`);
        },
      },
    );
  };

  const shownError = error ?? (create.error ? errorMessage(create.error) : null);

  return (
    <Modal
      open={open}
      onClose={close}
      title="New group"
      description={`Groups need a name and at least ${MIN_OTHERS} other people.`}
      footer={
        <>
          <Button variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button type="submit" form="new-group-form" loading={create.isPending}>
            Create group{members.length > 0 ? ` (${members.length + 1})` : ''}
          </Button>
        </>
      }
    >
      <form id="new-group-form" onSubmit={onSubmit} noValidate className="space-y-4">
        {shownError && <FormAlert>{shownError}</FormAlert>}
        <Input label="Group name" placeholder="e.g. Weekend trip" value={name} onChange={(e) => setName(e.target.value)} maxLength={50} />
        <UserPicker selected={members} onChange={setMembers} label="Members" />
      </form>
    </Modal>
  );
}
