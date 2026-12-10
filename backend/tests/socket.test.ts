import { createServer, type Server as HttpServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Server } from 'socket.io';
import { io as connect, type Socket } from 'socket.io-client';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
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
});
