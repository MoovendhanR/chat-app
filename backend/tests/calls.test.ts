import { describe, expect, it } from 'vitest';
import { Conversation } from '../src/models/conversation.model.js';
import { Message } from '../src/models/message.model.js';
import { signup, useTestDatabase, type TestUser } from './helpers.js';

useTestDatabase();

async function directChat(a: TestUser, b: TestUser): Promise<string> {
  const response = await a.agent.post('/api/conversations/direct').send({ userId: b.user._id }).expect(201);
  return response.body._id as string;
}

async function recordCall(conversationId: string, senderId: string, text: string, createdAt: Date) {
  await Message.create({
    conversationId,
    sender: senderId,
    text,
    type: 'system',
    createdAt,
    updatedAt: createdAt,
  });
}

describe('call history', () => {
  it('lists direct-call activity with direction and duration for the signed-in user', async () => {
    const ana = await signup('ana');
    const ravi = await signup('ravi');
    const eve = await signup('eve');
    const anaRavi = await directChat(ana, ravi);
    const anaEve = await directChat(ana, eve);
    const now = Date.now();

    await recordCall(anaRavi, ana.user._id, 'Voice call · 03:12', new Date(now - 3000));
    await recordCall(anaRavi, ravi.user._id, 'Missed voice call', new Date(now - 2000));
    await recordCall(anaRavi, ravi.user._id, 'Voice call declined', new Date(now - 1000));
    await recordCall(anaRavi, ravi.user._id, 'Video call · 01:05', new Date(now - 500));
    await recordCall(anaEve, ana.user._id, 'Voice call · 00:25', new Date(now));
    await recordCall(anaEve, eve.user._id, 'Eve added someone', new Date(now + 1000));

    const response = await ana.agent.get('/api/conversations/calls').expect(200);
    expect(response.body.calls).toHaveLength(5);
    expect(response.body.calls).toMatchObject([
      { peer: { username: 'eve' }, direction: 'outgoing', status: 'completed', duration: '00:25' },
      { peer: { username: 'ravi' }, direction: 'incoming', status: 'completed', duration: '01:05', kind: 'video' },
      { peer: { username: 'ravi' }, direction: 'outgoing', status: 'declined' },
      { peer: { username: 'ravi' }, direction: 'incoming', status: 'missed' },
      { peer: { username: 'ravi' }, direction: 'outgoing', status: 'completed', duration: '03:12', kind: 'audio' },
    ]);
  });

  it('filters by peer, paginates, and never exposes another user’s calls', async () => {
    const ana = await signup('ana');
    const ravi = await signup('ravi');
    const eve = await signup('eve');
    const stranger = await signup('stranger');
    const anaRavi = await directChat(ana, ravi);
    const anaEve = await directChat(ana, eve);
    const strangerRavi = await directChat(stranger, ravi);
    const now = Date.now();

    await recordCall(anaRavi, ana.user._id, 'Voice call · 00:01', new Date(now - 3000));
    await recordCall(anaRavi, ana.user._id, 'Missed voice call', new Date(now - 2000));
    await recordCall(anaEve, ana.user._id, 'Missed voice call', new Date(now - 1000));
    await recordCall(strangerRavi, stranger.user._id, 'Voice call · 00:10', new Date(now));

    const first = await ana.agent.get('/api/conversations/calls').query({ limit: 1, search: 'RAV' }).expect(200);
    expect(first.body.calls).toHaveLength(1);
    expect(first.body.calls[0].peer.username).toBe('ravi');
    expect(first.body.calls[0].status).toBe('missed');
    expect(first.body.nextCursor).toEqual(expect.any(String));

    const second = await ana.agent
      .get('/api/conversations/calls')
      .query({ limit: 1, search: 'RAV', before: first.body.nextCursor })
      .expect(200);
    expect(second.body.calls).toHaveLength(1);
    expect(second.body.calls[0].peer.username).toBe('ravi');
    expect(second.body.nextCursor).toBeNull();
  });
});
