import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Camera, Trash2 } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Avatar, Button, Input, Modal, Spinner, Textarea } from '@/components/ui';
import { FormAlert } from '@/components/auth/FormAlert';
import { useCurrentUser } from '@/hooks/useAuth';
import { api, errorMessage, isApiError, uploadFile } from '@/lib/api';
import { qk } from '@/lib/queryKeys';
import { MAX_UPLOAD_BYTES } from '@/lib/constants';
import { profileSchema, validate } from '@/lib/validation';
import type { Conversation, PublicUser } from '@/types';

export function EditProfileModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const me = useCurrentUser();
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [fullName, setFullName] = useState(me.fullName);
  const [bio, setBio] = useState(me.bio ?? '');
  const [avatarUrl, setAvatarUrl] = useState(me.avatarUrl ?? '');
  const [uploading, setUploading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (open) {
      setFullName(me.fullName);
      setBio(me.bio ?? '');
      setAvatarUrl(me.avatarUrl ?? '');
      setErrors({});
    }
  }, [open, me]);

  const save = useMutation({
    mutationFn: api.updateMe,
    onSuccess: (user: PublicUser) => {
      qc.setQueryData(qk.me, user);
      // Reflect the new name/avatar in cached conversations without a refetch.
      qc.setQueryData<Conversation[]>(qk.conversations, (list) =>
        list?.map((c) => ({ ...c, participants: c.participants.map((p) => (p._id === user._id ? user : p)) })),
      );
      toast.success('Profile updated');
      onClose();
    },
    onError: (e) => {
      if (isApiError(e)) setErrors(e.fieldErrors);
    },
  });

  const onPickFile = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Please choose an image file.');
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      toast.error('Images must be 10 MB or smaller.');
      return;
    }
    setUploading(true);
    try {
      const attachment = await uploadFile(file);
      setAvatarUrl(attachment.url);
    } catch (e) {
      toast.error(errorMessage(e, 'Upload failed'));
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const result = validate(profileSchema, { fullName, bio });
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    save.mutate({ fullName: result.data.fullName, bio: result.data.bio, avatarUrl });
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Edit profile"
      description="This is how others see you on Relay."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="profile-form" loading={save.isPending} disabled={uploading}>
            Save changes
          </Button>
        </>
      }
    >
      <form id="profile-form" onSubmit={onSubmit} noValidate className="space-y-5">
        {save.error && Object.keys(errors).length === 0 && <FormAlert>{errorMessage(save.error)}</FormAlert>}
        <div className="flex items-center gap-4">
          <div className="relative">
            <Avatar name={fullName || me.fullName} src={avatarUrl || undefined} size="xl" />
            {uploading && (
              <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/50 text-white">
                <Spinner label="Uploading avatar" />
              </span>
            )}
          </div>
          <div className="flex flex-col gap-2">
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="sr-only"
              id="avatar-file"
              onChange={(e) => void onPickFile(e.target.files?.[0])}
            />
            <Button
              variant="outline"
              size="sm"
              leftIcon={<Camera className="h-4 w-4" aria-hidden="true" />}
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
            >
              Upload photo
            </Button>
            {avatarUrl && (
              <Button
                variant="ghost"
                size="sm"
                leftIcon={<Trash2 className="h-4 w-4" aria-hidden="true" />}
                onClick={() => setAvatarUrl('')}
                disabled={uploading}
              >
                Remove
              </Button>
            )}
          </div>
        </div>
        <Input label="Full name" value={fullName} onChange={(e) => setFullName(e.target.value)} error={errors.fullName} autoComplete="name" />
        <Input label="Username" value={`@${me.username}`} disabled hint="Usernames can't be changed." />
        <Textarea
          label="Bio"
          rows={3}
          maxLength={160}
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          error={errors.bio}
          hint={`${bio.length}/160`}
          placeholder="A line about you"
          className="resize-none"
        />
      </form>
    </Modal>
  );
}
