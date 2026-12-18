import { createServer, type Server as HttpServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Server } from 'socket.io';
import { io as connect, type Socket } from 'socket.io-client';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { closeSocketServer, createSocketServer } from '../src/socket/index.js';
import type { ConversationDTO, MessageDTO } from '../src/types/api.js';
import { app, signup, useTestDatabase } from './helpers.js';

useTestDatabase();

let httpServer: HttpServer;
let io: Server;
let url: string;
const clients: Socket[] = [];

beforeAll(async () => {
  httpServer = createServer(app);
  io = createSocketServer(httpServer);
  await new Promise<void>((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
  url = `http://127.0.0.1:${(httpServer.address() as AddressInfo).port}`;
});

afterEach(() => {
  for (const client of clients.splice(0)) client.disconnect();
});

afterAll(async () => {
  await closeSocketServer(io);
});

function client(cookie?: string): Socket {
  const socket = connect(url, {
    transports: ['websocket'],
    reconnection: false,
    extraHeaders: cookie ? { cookie } : {},
  });
  clients.push(socket);
  return socket;
}

function once<T>(socket: Socket, event: string, timeoutMs = 5000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out waiting for "${event}"`)), timeoutMs);
    socket.once(event, (payload: T) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });
}

function emitAck<T>(socket: Socket, event: string, payload: unknown, timeoutMs = 5000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out waiting for "${event}" acknowledgement`)), timeoutMs);
    socket.emit(event, payload, (result: T) => {
      clearTimeout(timer);
      resolve(result);
    });
  });
}

describe('socket.io', () => {
  it('rejects a handshake without a valid jwt cookie', async () => {
    const anonymous = client();
    const error = await once<Error>(anonymous, 'connect_error');
    expect(error.message).toBe('UNAUTHENTICATED');

    const forged = client('jwt=not-a-real-token');
    expect((await once<Error>(forged, 'connect_error')).message).toBe('UNAUTHENTICATED');
  });

  it('delivers conversation:upsert and message:new to an authenticated member', async () => {
    const ana = await signup('ana');
    const ravi = await signup('ravi');

    const socket = client(ana.cookie);
    const snapshot = await once<{ onlineUserIds: string[] }>(socket, 'presence:snapshot');
    expect(snapshot.onlineUserIds).toContain(ana.user._id);

    // The chat is created after Ana connected: the server must join her socket to the new room.
    const upsert = once<{ conversation: ConversationDTO }>(socket, 'conversation:upsert');
    const created = await ravi.agent.post('/api/conversations/direct').send({ userId: ana.user._id }).expect(201);
    expect((await upsert).conversation._id).toBe(created.body._id);

    const incoming = once<{ message: MessageDTO }>(socket, 'message:new');
    const unreadUpsert = once<{ conversation: ConversationDTO }>(socket, 'conversation:upsert');
    await ravi.agent.post(`/api/conversations/${created.body._id}/messages`).send({ text: 'hello ana' }).expect(201);

    const { message } = await incoming;
    expect(message).toMatchObject({ conversationId: created.body._id, text: 'hello ana' });
    expect(message.sender.username).toBe('ravi');
    expect((await unreadUpsert).conversation.unreadCount).toBe(1);

    const read = once<{ conversationId: string; userId: string }>(socket, 'message:read');
    await ana.agent.post(`/api/conversations/${created.body._id}/read`).expect(204);
    expect(await read).toMatchObject({ conversationId: created.body._id, userId: ana.user._id });
  });

  it('supports direct audio call signaling and rejects non-members and group conversations', async () => {
    const ana = await signup('ana');
    const ravi = await signup('ravi');
    const sam = await signup('sam');
    const anaSocket = client(ana.cookie);
    const raviSocket = client(ravi.cookie);
    const samSocket = client(sam.cookie);

    await Promise.all([
      once<{ onlineUserIds: string[] }>(anaSocket, 'presence:snapshot'),
      once<{ onlineUserIds: string[] }>(raviSocket, 'presence:snapshot'),
      once<{ onlineUserIds: string[] }>(samSocket, 'presence:snapshot'),
    ]);

    const direct = await ana.agent.post('/api/conversations/direct').send({ userId: ravi.user._id }).expect(201);
    const incoming = once<{ callId: string; conversationId: string; caller: { _id: string } }>(raviSocket, 'voice:incoming');
    const started = await emitAck<
      | { ok: true; callId: string; peer: { _id: string } }
      | { ok: false; code: string }
    >(anaSocket, 'voice:call:start', { conversationId: direct.body._id });

    if (!started.ok) throw new Error(`Expected call to start, received ${started.code}`);
    expect(started.peer._id).toBe(ravi.user._id);
    expect(await incoming).toMatchObject({
      callId: started.callId,
      conversationId: direct.body._id,
      caller: { _id: ana.user._id },
    });

    const acceptedEvent = once<{ callId: string }>(anaSocket, 'voice:accepted');
    const accepted = await emitAck<{ ok: boolean }>(raviSocket, 'voice:call:accept', { callId: started.callId });
    expect(accepted.ok).toBe(true);
    expect(await acceptedEvent).toEqual({ callId: started.callId });

    const relayedOffer = once<{ callId: string; description: { type: string; sdp: string } }>(raviSocket, 'voice:offer');
    anaSocket.emit('voice:offer', {
      callId: started.callId,
      description: { type: 'offer', sdp: 'test-offer-sdp' },
    });
    expect(await relayedOffer).toEqual({
      callId: started.callId,
      description: { type: 'offer', sdp: 'test-offer-sdp' },
    });

    expect(await emitAck<{ ok: boolean }>(anaSocket, 'voice:call:active', { callId: started.callId })).toEqual({
      ok: true,
    });
    await new Promise<void>((resolve) => setTimeout(resolve, 1_100));
    expect(await emitAck<{ ok: boolean }>(raviSocket, 'voice:call:active', { callId: started.callId })).toEqual({
      ok: true,
    });

    const durationCallerActivity = once<{ message: { type: string; text: string } }>(anaSocket, 'message:new');
    const durationCalleeActivity = once<{ message: { type: string; text: string } }>(raviSocket, 'message:new');
    const ended = once<{ callId: string; reason: string }>(anaSocket, 'voice:ended');
    await emitAck<{ ok: boolean }>(raviSocket, 'voice:call:hangup', { callId: started.callId });
    expect(await ended).toEqual({ callId: started.callId, reason: 'ended' });
    const callerMessage = (await durationCallerActivity).message;
    expect(callerMessage.type).toBe('system');
    expect(callerMessage.text).toMatch(/^Voice call · 00:\d{2}$/);
    expect(Number(callerMessage.text.slice(-2))).toBeGreaterThan(0);
    expect((await durationCalleeActivity).message.text).toBe(callerMessage.text);

    const forbidden = await emitAck<{ ok: boolean; code?: string }>(samSocket, 'voice:call:start', {
      conversationId: direct.body._id,
    });
    expect(forbidden).toEqual({ ok: false, code: 'FORBIDDEN' });

    const group = await ana.agent
      .post('/api/conversations/group')
      .send({ name: 'Group', memberIds: [ravi.user._id, sam.user._id] })
      .expect(201);
    const notDirect = await emitAck<{ ok: boolean; code?: string }>(samSocket, 'voice:call:start', {
      conversationId: group.body._id,
    });
    expect(notDirect).toEqual({ ok: false, code: 'NOT_DIRECT' });

    const nextIncoming = once<{ callId: string; kind: string }>(raviSocket, 'voice:incoming');
    const nextCall = await emitAck<
      | { ok: true; callId: string; peer: { _id: string } }
      | { ok: false; code: string }
    >(anaSocket, 'voice:call:start', { conversationId: direct.body._id, kind: 'video' });
    if (!nextCall.ok) throw new Error(`Expected call to start, received ${nextCall.code}`);
    expect(await nextIncoming).toMatchObject({ callId: nextCall.callId, kind: 'video' });

    const callerActivity = once<{ message: { type: string; text: string; sender: { _id: string } } }>(anaSocket, 'message:new');
    const calleeActivity = once<{ message: { type: string; text: string; sender: { _id: string } } }>(raviSocket, 'message:new');
    const declined = once<{ callId: string; reason: string }>(anaSocket, 'voice:ended');
    expect(await emitAck<{ ok: boolean }>(raviSocket, 'voice:call:reject', { callId: nextCall.callId })).toEqual({
      ok: true,
    });
    expect(await declined).toEqual({ callId: nextCall.callId, reason: 'rejected' });

    const expectedActivity = { type: 'system', text: 'Video call declined', sender: { _id: ravi.user._id } };
    expect((await callerActivity).message).toMatchObject(expectedActivity);
    expect((await calleeActivity).message).toMatchObject(expectedActivity);
  });

  it('records unanswered calls as missed-call activity in the chat', async () => {
    const ana = await signup('ana');
    const ravi = await signup('ravi');
    const anaSocket = client(ana.cookie);
    const raviSocket = client(ravi.cookie);

    await Promise.all([
      once<{ onlineUserIds: string[] }>(anaSocket, 'presence:snapshot'),
      once<{ onlineUserIds: string[] }>(raviSocket, 'presence:snapshot'),
    ]);

    const direct = await ana.agent.post('/api/conversations/direct').send({ userId: ravi.user._id }).expect(201);
    vi.useFakeTimers();
    try {
      const incoming = once<{ callId: string }>(raviSocket, 'voice:incoming', 31_000);
      const started = await emitAck<
        | { ok: true; callId: string; peer: { _id: string } }
        | { ok: false; code: string }
      >(anaSocket, 'voice:call:start', { conversationId: direct.body._id });
      if (!started.ok) throw new Error(`Expected call to start, received ${started.code}`);
      expect(await incoming).toMatchObject({ callId: started.callId });

      const callerEnded = once<{ callId: string; reason: string }>(anaSocket, 'voice:ended', 31_000);
      const calleeEnded = once<{ callId: string; reason: string }>(raviSocket, 'voice:ended', 31_000);
      const callerActivity = once<{ message: { type: string; text: string; sender: { _id: string } } }>(
        anaSocket,
        'message:new',
        31_000,
      );
      const calleeActivity = once<{ message: { type: string; text: string; sender: { _id: string } } }>(
        raviSocket,
        'message:new',
        31_000,
      );

      await vi.advanceTimersByTimeAsync(30_000);

      expect(await callerEnded).toEqual({ callId: started.callId, reason: 'no-answer' });
      expect(await calleeEnded).toEqual({ callId: started.callId, reason: 'no-answer' });
      const expectedActivity = { type: 'system', text: 'Missed voice call', sender: { _id: ana.user._id } };
      expect((await callerActivity).message).toMatchObject(expectedActivity);
      expect((await calleeActivity).message).toMatchObject(expectedActivity);
      const history = await ana.agent.get(`/api/conversations/${direct.body._id}/messages`).expect(200);
      expect(history.body.messages.find((message: { text: string }) => message.text === expectedActivity.text)).toMatchObject(
        expectedActivity,
      );
    } finally {
      vi.useRealTimers();
    }
  });
});
