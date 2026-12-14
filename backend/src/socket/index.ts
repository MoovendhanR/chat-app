import type { Server as HttpServer } from 'node:http';
import { Server, type Socket } from 'socket.io';
import { z } from 'zod';
import { env, isProduction } from '../config/env.js';
import { Conversation } from '../models/conversation.model.js';
import { User } from '../models/user.model.js';
import { objectId } from '../schemas/common.schemas.js';
import { AUTH_COOKIE, readCookie, verifyToken } from '../utils/token.js';
import { attachIo, conversationRoom, userRoom } from './emitter.js';
import { PresenceTracker } from './presence.js';
import { VoiceCallRegistry } from './voiceCalls.js';

type SocketData = { userId: string };
type AppSocket = Socket & { data: SocketData };

const typingSchema = z.object({ conversationId: objectId, isTyping: z.boolean() });

export function createSocketServer(httpServer: HttpServer): Server {
  const io = new Server(httpServer, {
    // Production serves the client from the same origin; dev runs Vite on CLIENT_URL.
    cors: isProduction ? undefined : { origin: env.CLIENT_URL, credentials: true },
  });
  const presence = new PresenceTracker();
  const voiceCalls = new VoiceCallRegistry(io, presence);

  // Handshake auth: the same httpOnly `jwt` cookie the REST API uses.
  io.use(async (socket, next) => {
    try {
      const userId = verifyToken(readCookie(socket.handshake.headers.cookie, AUTH_COOKIE));
      if (!userId || !(await User.exists({ _id: userId }))) {
        next(new Error('UNAUTHENTICATED'));
        return;
      }
      (socket as AppSocket).data.userId = userId;
      next();
    } catch (error) {
      next(error instanceof Error ? error : new Error('UNAUTHENTICATED'));
    }
  });

  io.on('connection', async (rawSocket) => {
    const socket = rawSocket as AppSocket;
    const { userId } = socket.data;
    voiceCalls.register(socket, userId);

    // Register handlers first so nothing sent during the async setup is dropped.
    socket.on('typing', (payload: unknown) => {
      const parsed = typingSchema.safeParse(payload);
      if (!parsed.success) return;
      const room = conversationRoom(parsed.data.conversationId);
      // Being in the room is the membership check: sockets only ever join their own conversations.
      if (!socket.rooms.has(room)) return;
      socket
        .to(room)
        .except(userRoom(userId))
        .emit('typing', { conversationId: parsed.data.conversationId, userId, isTyping: parsed.data.isTyping });
    });

    socket.on('disconnect', async () => {
      if (!presence.remove(userId, socket.id)) return;
      const lastSeen = new Date();
      io.emit('presence:update', { userId, online: false, lastSeen: lastSeen.toISOString() });
      try {
        await User.updateOne({ _id: userId }, { $set: { lastSeen } });
      } catch (error) {
        console.error('Failed to update lastSeen:', error);
      }
    });

    try {
      socket.join(userRoom(userId));
      const conversations = await Conversation.find({ participants: userId }).select('_id').lean();
      socket.join(conversations.map((c) => conversationRoom(String(c._id))));
    } catch (error) {
      console.error('Socket setup failed:', error);
      socket.disconnect(true);
      return;
    }
    if (!socket.connected) return; // client left while we were loading rooms

    const cameOnline = presence.add(userId, socket.id);
    socket.emit('presence:snapshot', { onlineUserIds: presence.onlineUserIds() });
    if (cameOnline) {
      socket.broadcast.emit('presence:update', { userId, online: true, lastSeen: new Date().toISOString() });
    }
  });

  attachIo(io);
  return io;
}

export async function closeSocketServer(io: Server): Promise<void> {
  attachIo(null);
  await new Promise<void>((resolve) => {
    io.close(() => resolve());
  });
}
