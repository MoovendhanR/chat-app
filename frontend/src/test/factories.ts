import type { ClientMessage, PublicUser } from '@/types';

export const user = (id: string, fullName = `User ${id}`): PublicUser => ({
  _id: id,
  fullName,
  username: `user_${id}`,
  lastSeen: '2024-01-01T00:00:00.000Z',
});

let n = 0;
export const msg = (sender: PublicUser, createdAt: string, overrides: Partial<ClientMessage> = {}): ClientMessage => ({
  _id: `m${++n}`,
  conversationId: 'c1',
  sender,
  text: 'hello',
  attachments: [],
  readBy: [sender._id],
  type: 'text',
  createdAt,
  ...overrides,
});
