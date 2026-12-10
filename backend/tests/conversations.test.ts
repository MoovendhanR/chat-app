import { describe, expect, it } from 'vitest';
import type { ConversationDTO, MessageDTO } from '../src/types/api.js';
import { signup, useTestDatabase, type TestUser } from './helpers.js';

useTestDatabase();

async function directChat(a: TestUser, b: TestUser): Promise<ConversationDTO> {
  const res = await a.agent.post('/api/conversations/direct').send({ userId: b.user._id });
  expect([200, 201]).toContain(res.status);
  return res.body as ConversationDTO;
}

async function unreadFor(user: TestUser, conversationId: string): Promise<number> {
  const res = await user.agent.get('/api/conversations').expect(200);
  const conversation = (res.body as ConversationDTO[]).find((c) => c._id === conversationId);
  return conversation?.unreadCount ?? -1;
}

async function allMessages(user: TestUser, conversationId: string): Promise<MessageDTO[]> {
  const res = await user.agent.get(`/api/conversations/${conversationId}/messages`).expect(200);
  return res.body.messages as MessageDTO[];
}

describe('direct conversations', () => {
  it('find-or-create is idempotent from both sides', async () => {
    const ana = await signup('ana');
    const ravi = await signup('ravi');

    const first = await ana.agent.post('/api/conversations/direct').send({ userId: ravi.user._id }).expect(201);
    const again = await ana.agent.post('/api/conversations/direct').send({ userId: ravi.user._id }).expect(200);
    const reverse = await ravi.agent.post('/api/conversations/direct').send({ userId: ana.user._id }).expect(200);

    expect(again.body._id).toBe(first.body._id);
    expect(reverse.body._id).toBe(first.body._id);
    expect(first.body).toMatchObject({ type: 'direct', admins: [], unreadCount: 0 });
    expect((first.body as ConversationDTO).participants.map((p) => p.username).sort()).toEqual(['ana', 'ravi']);

    const list = await ana.agent.get('/api/conversations').expect(200);
    expect(list.body).toHaveLength(1);
  });

  it('rejects chatting with yourself or an unknown user', async () => {
    const ana = await signup('ana');
    await ana.agent.post('/api/conversations/direct').send({ userId: ana.user._id }).expect(400);
    const unknown = await ana.agent
      .post('/api/conversations/direct')
      .send({ userId: '0123456789abcdef01234567' })
      .expect(404);
    expect(unknown.body.error.code).toBe('USER_NOT_FOUND');
    const invalid = await ana.agent.post('/api/conversations/direct').send({ userId: 'nope' }).expect(400);
    expect(invalid.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('returns 403 to non-members', async () => {
    const ana = await signup('ana');
    const ravi = await signup('ravi');
    const eve = await signup('eve');
    const chat = await directChat(ana, ravi);

    const read = await eve.agent.get(`/api/conversations/${chat._id}/messages`).expect(403);
    expect(read.body.error.code).toBe('NOT_A_MEMBER');
    await eve.agent.post(`/api/conversations/${chat._id}/messages`).send({ text: 'hi' }).expect(403);
    await eve.agent.post(`/api/conversations/${chat._id}/read`).expect(403);
  });
});

describe('messages', () => {
  it('sends messages and paginates oldest → newest with a cursor', async () => {
    const ana = await signup('ana');
    const ravi = await signup('ravi');
    const chat = await directChat(ana, ravi);

    for (let i = 1; i <= 5; i++) {
      const res = await ana.agent.post(`/api/conversations/${chat._id}/messages`).send({ text: `m${i}` }).expect(201);
      expect(res.body).toMatchObject({ conversationId: chat._id, text: `m${i}`, type: 'text', readBy: [], attachments: [] });
      expect(res.body.sender).toMatchObject({ _id: ana.user._id, username: 'ana' });
      expect(res.body.sender).not.toHaveProperty('password');
      await new Promise((resolve) => setTimeout(resolve, 5)); // distinct createdAt values
    }

    const url = `/api/conversations/${chat._id}/messages`;
    const page1 = await ravi.agent.get(url).query({ limit: 2 }).expect(200);
    expect(page1.body.messages.map((m: MessageDTO) => m.text)).toEqual(['m4', 'm5']);
    expect(page1.body.nextCursor).toEqual(expect.any(String));

    const page2 = await ravi.agent.get(url).query({ limit: 2, before: page1.body.nextCursor }).expect(200);
    expect(page2.body.messages.map((m: MessageDTO) => m.text)).toEqual(['m2', 'm3']);

    const page3 = await ravi.agent.get(url).query({ limit: 2, before: page2.body.nextCursor }).expect(200);
    expect(page3.body.messages.map((m: MessageDTO) => m.text)).toEqual(['m1']);
    expect(page3.body.nextCursor).toBeNull();

    const list = await ravi.agent.get('/api/conversations').expect(200);
    expect(list.body[0].lastMessage.text).toBe('m5');
  });

  it('validates message bodies and query params', async () => {
    const ana = await signup('ana');
    const ravi = await signup('ravi');
    const chat = await directChat(ana, ravi);
    const url = `/api/conversations/${chat._id}/messages`;

    await ana.agent.post(url).send({}).expect(400);
    await ana.agent.post(url).send({ text: '   ' }).expect(400);
    await ana.agent.post(url).send({ text: 'x'.repeat(4001) }).expect(400);
    await ana.agent.get(url).query({ limit: 51 }).expect(400);
    await ana.agent.get(url).query({ before: 'yesterday' }).expect(400);

    const withFile = await ana.agent
      .post(url)
      .send({ attachments: [{ url: '/uploads/a.png', name: 'a.png', mimeType: 'image/png', size: 10 }] })
      .expect(201);
    expect(withFile.body.text).toBe('');
    expect(withFile.body.attachments).toHaveLength(1);
  });

  it('read receipts reduce the unread count', async () => {
    const ana = await signup('ana');
    const ravi = await signup('ravi');
    const chat = await directChat(ana, ravi);

    await ana.agent.post(`/api/conversations/${chat._id}/messages`).send({ text: 'one' }).expect(201);
    await ana.agent.post(`/api/conversations/${chat._id}/messages`).send({ text: 'two' }).expect(201);

    expect(await unreadFor(ravi, chat._id)).toBe(2);
    expect(await unreadFor(ana, chat._id)).toBe(0); // own messages never count

    await ravi.agent.post(`/api/conversations/${chat._id}/read`).expect(204);
    expect(await unreadFor(ravi, chat._id)).toBe(0);

    const messages = await allMessages(ana, chat._id);
    expect(messages.every((m) => m.readBy.includes(ravi.user._id))).toBe(true);
  });
});

describe('groups', () => {
  it('creates a group, adds, removes and leaves with system messages', async () => {
    const ana = await signup('ana', 'Ana');
    const ravi = await signup('ravi', 'Ravi');
    const mira = await signup('mira', 'Mira');
    const leo = await signup('leo', 'Leo');

    const created = await ana.agent
      .post('/api/conversations/group')
      .send({ name: 'Team', memberIds: [ravi.user._id, mira.user._id] })
      .expect(201);
    const group = created.body as ConversationDTO;
    expect(group).toMatchObject({ type: 'group', name: 'Team', admins: [ana.user._id] });
    expect(group.participants).toHaveLength(3);
    expect(group.lastMessage).toMatchObject({ type: 'system', text: 'Ana created the group "Team"' });

    // Only admins manage members.
    const forbidden = await ravi.agent
      .post(`/api/conversations/${group._id}/members`)
      .send({ userIds: [leo.user._id] })
      .expect(403);
    expect(forbidden.body.error.code).toBe('NOT_ADMIN');

    const added = await ana.agent
      .post(`/api/conversations/${group._id}/members`)
      .send({ userIds: [leo.user._id] })
      .expect(200);
    expect(added.body.participants).toHaveLength(4);
    expect(added.body.lastMessage.text).toBe('Ana added Leo');

    const renamed = await ana.agent.patch(`/api/conversations/${group._id}`).send({ name: 'Core team' }).expect(200);
    expect(renamed.body.name).toBe('Core team');

    const removed = await ana.agent.delete(`/api/conversations/${group._id}/members/${mira.user._id}`).expect(200);
    expect(removed.body.participants.map((p: { username: string }) => p.username).sort()).toEqual([
      'ana',
      'leo',
      'ravi',
    ]);
    expect(removed.body.lastMessage.text).toBe('Ana removed Mira');
    await mira.agent.get(`/api/conversations/${group._id}/messages`).expect(403);

    await leo.agent.delete(`/api/conversations/${group._id}/members/${leo.user._id}`).expect(204);
    await leo.agent.get(`/api/conversations/${group._id}/messages`).expect(403);

    const texts = (await allMessages(ana, group._id)).filter((m) => m.type === 'system').map((m) => m.text);
    expect(texts).toEqual([
      'Ana created the group "Team"',
      'Ana added Leo',
      'Ana renamed the group to "Core team"',
      'Ana removed Mira',
      'Leo left',
    ]);

    // The last admin leaving promotes someone else.
    await ana.agent.delete(`/api/conversations/${group._id}/members/${ana.user._id}`).expect(204);
    const list = await ravi.agent.get('/api/conversations').expect(200);
    expect(list.body[0].admins).toEqual([ravi.user._id]);
  });

  it('requires at least two other members', async () => {
    const ana = await signup('ana');
    const ravi = await signup('ravi');
    const res = await ana.agent
      .post('/api/conversations/group')
      .send({ name: 'Pair', memberIds: [ravi.user._id, ana.user._id] })
      .expect(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});
