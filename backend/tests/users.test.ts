import { describe, expect, it } from 'vitest';
import type { PublicUser } from '../src/types/api.js';
import { signup, useTestDatabase } from './helpers.js';

useTestDatabase();

describe('users', () => {
  it('searches by username or full name and excludes the caller', async () => {
    const ana = await signup('ana', 'Ana Silva');
    await signup('anabel', 'Anabel Costa');
    await signup('ravi', 'Ravi Kumar');

    const res = await ana.agent.get('/api/users').query({ search: 'ana' }).expect(200);
    const usernames = (res.body as PublicUser[]).map((u) => u.username);
    expect(usernames).toEqual(['anabel']);

    const byName = await ana.agent.get('/api/users').query({ search: 'kumar' }).expect(200);
    expect((byName.body as PublicUser[]).map((u) => u.username)).toEqual(['ravi']);

    const all = await ana.agent.get('/api/users').expect(200);
    expect((all.body as PublicUser[]).map((u) => u.username).sort()).toEqual(['anabel', 'ravi']);
    expect(all.body[0]).not.toHaveProperty('password');
  });

  it('treats search input as text, not a regex', async () => {
    const ana = await signup('ana');
    await signup('ravi');
    const res = await ana.agent.get('/api/users').query({ search: '.*' }).expect(200);
    expect(res.body).toEqual([]);
  });

  it('updates and clears profile fields', async () => {
    const ana = await signup('ana');
    const updated = await ana.agent
      .patch('/api/users/me')
      .send({ fullName: 'Ana S.', bio: 'Hello there', avatarUrl: '/uploads/abc.png' })
      .expect(200);
    expect(updated.body).toMatchObject({ fullName: 'Ana S.', bio: 'Hello there', avatarUrl: '/uploads/abc.png' });

    const cleared = await ana.agent.patch('/api/users/me').send({ bio: '' }).expect(200);
    expect(cleared.body).not.toHaveProperty('bio');

    const invalid = await ana.agent.patch('/api/users/me').send({ avatarUrl: 'javascript:alert(1)' }).expect(400);
    expect(invalid.body.error.code).toBe('VALIDATION_ERROR');
  });
});
