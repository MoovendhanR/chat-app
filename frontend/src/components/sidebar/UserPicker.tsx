import { useState } from 'react';
import { Check, Search, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Avatar, Input, Spinner } from '@/components/ui';
import { useUserSearch } from '@/hooks/useUserSearch';
import type { PublicUser } from '@/types';

type Props = {
  selected: PublicUser[];
  onChange: (users: PublicUser[]) => void;
  /** Users that can't be picked (e.g. existing members). */
  excludeIds?: string[];
  label?: string;
};

/** Search-as-you-type multi-select of users with removable chips. */
export function UserPicker({ selected, onChange, excludeIds = [], label = 'Add people' }: Props) {
  const [search, setSearch] = useState('');
  const { data, isFetching, term } = useUserSearch(search);
  const selectedIds = new Set(selected.map((u) => u._id));
  const results = (term ? data ?? [] : []).filter((u) => !excludeIds.includes(u._id));

  const toggle = (u: PublicUser) =>
    onChange(selectedIds.has(u._id) ? selected.filter((s) => s._id !== u._id) : [...selected, u]);

  return (
    <div className="space-y-3">
      {selected.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label="Selected people">
          {selected.map((u) => (
            <li key={u._id}>
              <button
                type="button"
                onClick={() => toggle(u)}
                className="inline-flex items-center gap-1.5 rounded-full bg-accent/10 py-1 pl-1 pr-2 text-xs font-medium text-accent transition hover:bg-accent/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                aria-label={`Unselect ${u.fullName}`}
              >
                <Avatar name={u.fullName} src={u.avatarUrl} size="xs" />
                {u.fullName}
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <Input
        label={label}
        placeholder="Search by name or username"
        type="search"
        autoComplete="off"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        leftIcon={isFetching ? <Spinner label="Searching" /> : <Search className="h-4 w-4" />}
      />
      {term && (
        <ul className="max-h-60 space-y-0.5 overflow-y-auto" role="listbox" aria-multiselectable="true" aria-label="People">
          {results.length === 0 && !isFetching && <li className="px-2 py-3 text-sm text-muted">No people found.</li>}
          {results.map((u) => {
            const isSelected = selectedIds.has(u._id);
            return (
              <li key={u._id} role="option" aria-selected={isSelected}>
                <button
                  type="button"
                  onClick={() => toggle(u)}
                  className={cn(
                    'flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                    isSelected ? 'bg-accent/10' : 'hover:bg-surface-2',
                  )}
                >
                  <Avatar name={u.fullName} src={u.avatarUrl} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{u.fullName}</span>
                    <span className="block truncate text-xs text-muted">@{u.username}</span>
                  </span>
                  <span
                    className={cn(
                      'flex h-5 w-5 items-center justify-center rounded-md border transition',
                      isSelected ? 'border-transparent bg-brand text-white' : 'border-border',
                    )}
                    aria-hidden="true"
                  >
                    {isSelected && <Check className="h-3.5 w-3.5" />}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
