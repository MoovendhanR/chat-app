import { randomUUID } from 'node:crypto';
import type { Server, Socket } from 'socket.io';
import { z } from 'zod';
import { Conversation } from '../models/conversation.model.js';
import { PUBLIC_USER_FIELDS, User } from '../models/user.model.js';
import { objectId } from '../schemas/common.schemas.js';
import { createSystemMessage } from '../services/message.service.js';
import { toPublicUser, type UserShape } from '../services/serializers.js';
import { userRoom } from './emitter.js';
import type { PresenceTracker } from './presence.js';

const RING_TIMEOUT_MS = 30_000;

const startSchema = z.object({
  conversationId: objectId,
  kind: z.enum(['audio', 'video']).default('audio'),
});
const callIdSchema = z.object({ callId: z.string().uuid() });
const descriptionSchema = z.object({
  callId: z.string().uuid(),
  description: z.object({
    type: z.enum(['offer', 'answer']),
    sdp: z.string().min(1).max(64_000),
  }),
});
const candidateSchema = z.object({
  callId: z.string().uuid(),
  candidate: z.object({
    candidate: z.string().max(4096),
    sdpMid: z.string().max(256).nullable().optional(),
    sdpMLineIndex: z.number().int().nullable().optional(),
    usernameFragment: z.string().max(256).optional(),
  }),
});

type VoiceCallErrorCode =
  | 'INVALID_REQUEST'
  | 'NOT_FOUND'
  | 'FORBIDDEN'
  | 'NOT_DIRECT'
  | 'OFFLINE'
  | 'BUSY'
  | 'INVALID_STATE'
  | 'SERVER_ERROR';

type StartAck = (result: { ok: true; callId: string; peer: ReturnType<typeof toPublicUser> } | { ok: false; code: VoiceCallErrorCode }) => void;
type ActionAck = (result: { ok: true } | { ok: false; code: VoiceCallErrorCode }) => void;
type EndReason = 'rejected' | 'cancelled' | 'no-answer' | 'ended' | 'disconnected' | 'answered-elsewhere';

type CallSession = {
  callId: string;
  conversationId: string;
  callerId: string;
  calleeId: string;
  caller: UserShape;
  callee: UserShape;
  callerSocketId: string;
  calleeSocketId?: string;
  accepted: boolean;
  kind: 'audio' | 'video';
  connectedAt?: number;
  timer?: ReturnType<typeof setTimeout>;
};

function formatCallDuration(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const time = [minutes, seconds].map((part) => String(part).padStart(2, '0')).join(':');
  return hours > 0 ? `${String(hours).padStart(2, '0')}:${time}` : time;
}

export class VoiceCallRegistry {
  private readonly calls = new Map<string, CallSession>();
  private readonly activeByUser = new Map<string, string>();

  constructor(
    private readonly io: Server,
    private readonly presence: PresenceTracker,
  ) {}

  register(socket: Socket, userId: string): void {
    socket.on('voice:call:start', (payload: unknown, ack?: StartAck) => {
      void this.start(socket, userId, payload, ack);
    });
    socket.on('voice:call:accept', (payload: unknown, ack?: ActionAck) => {
      this.accept(socket, userId, payload, ack);
    });
    socket.on('voice:call:active', (payload: unknown, ack?: ActionAck) => {
      this.markActive(socket, userId, payload, ack);
    });
    socket.on('voice:call:reject', (payload: unknown, ack?: ActionAck) => {
      this.endRingingCall(socket, userId, payload, 'callee', 'rejected', ack);
    });
    socket.on('voice:call:cancel', (payload: unknown, ack?: ActionAck) => {
      this.endRingingCall(socket, userId, payload, 'caller', 'cancelled', ack);
    });
    socket.on('voice:call:hangup', (payload: unknown, ack?: ActionAck) => {
      this.hangup(socket, userId, payload, ack);
    });
    socket.on('voice:offer', (payload: unknown) => this.relayDescription(socket, userId, payload, 'offer'));
    socket.on('voice:answer', (payload: unknown) => this.relayDescription(socket, userId, payload, 'answer'));
    socket.on('voice:ice', (payload: unknown) => this.relayCandidate(socket, userId, payload));
    socket.on('disconnect', () => this.endCallsForSocket(socket.id));
  }

  private async start(socket: Socket, userId: string, payload: unknown, ack?: StartAck): Promise<void> {
    const parsed = startSchema.safeParse(payload);
    if (!parsed.success) {
      this.reply(socket, ack, { ok: false, code: 'INVALID_REQUEST' });
      return;
    }

    try {
      const conversation = await Conversation.findById(parsed.data.conversationId).select('type participants').lean();
      if (!conversation) {
        this.reply(socket, ack, { ok: false, code: 'NOT_FOUND' });
        return;
      }

      const participantIds = conversation.participants.map(String);
      if (!participantIds.includes(userId)) {
        this.reply(socket, ack, { ok: false, code: 'FORBIDDEN' });
        return;
      }
      if (conversation.type !== 'direct' || participantIds.length !== 2) {
        this.reply(socket, ack, { ok: false, code: 'NOT_DIRECT' });
        return;
      }

      const calleeId = participantIds.find((id) => id !== userId);
      if (!calleeId) {
        this.reply(socket, ack, { ok: false, code: 'NOT_DIRECT' });
        return;
      }
      if (!this.presence.isOnline(calleeId)) {
        this.reply(socket, ack, { ok: false, code: 'OFFLINE' });
        return;
      }

      const [caller, callee] = await Promise.all([
        User.findById(userId).select(PUBLIC_USER_FIELDS).lean(),
        User.findById(calleeId).select(PUBLIC_USER_FIELDS).lean(),
      ]);
      if (!socket.connected) return;
      if (!caller || !callee) {
        this.reply(socket, ack, { ok: false, code: 'NOT_FOUND' });
        return;
      }
      if (!this.presence.isOnline(calleeId)) {
        this.reply(socket, ack, { ok: false, code: 'OFFLINE' });
        return;
      }
      if (this.activeByUser.has(userId) || this.activeByUser.has(calleeId)) {
        this.reply(socket, ack, { ok: false, code: 'BUSY' });
        return;
      }

      const call: CallSession = {
        callId: randomUUID(),
        conversationId: String(conversation._id),
        callerId: userId,
        calleeId,
        caller,
        callee,
        callerSocketId: socket.id,
        accepted: false,
        kind: parsed.data.kind,
      };
      call.timer = setTimeout(() => this.finish(call, 'no-answer'), RING_TIMEOUT_MS);
      call.timer.unref?.();
      this.calls.set(call.callId, call);
      this.activeByUser.set(userId, call.callId);
      this.activeByUser.set(calleeId, call.callId);

      this.reply(socket, ack, { ok: true, callId: call.callId, peer: toPublicUser(callee) });
      this.io.to(userRoom(calleeId)).emit('voice:incoming', {
        callId: call.callId,
        conversationId: call.conversationId,
        caller: toPublicUser(caller),
        kind: call.kind,
      });
    } catch (error) {
      console.error('Failed to start voice call:', error);
      this.reply(socket, ack, { ok: false, code: 'SERVER_ERROR' });
    }
  }

  private accept(socket: Socket, userId: string, payload: unknown, ack?: ActionAck): void {
    const parsed = callIdSchema.safeParse(payload);
    if (!parsed.success) {
      this.reply(socket, ack, { ok: false, code: 'INVALID_REQUEST' });
      return;
    }

    const call = this.calls.get(parsed.data.callId);
    if (!call || call.calleeId !== userId || call.accepted) {
      this.reply(socket, ack, { ok: false, code: 'INVALID_STATE' });
      return;
    }

    call.accepted = true;
    call.calleeSocketId = socket.id;
    if (call.timer) clearTimeout(call.timer);
    this.io.to(call.callerSocketId).emit('voice:accepted', { callId: call.callId });
    this.io.in(userRoom(userId)).except(socket.id).emit('voice:ended', {
      callId: call.callId,
      reason: 'answered-elsewhere',
    });
    this.reply(socket, ack, { ok: true });
  }

  private markActive(socket: Socket, userId: string, payload: unknown, ack?: ActionAck): void {
    const parsed = callIdSchema.safeParse(payload);
    if (!parsed.success) {
      this.reply(socket, ack, { ok: false, code: 'INVALID_REQUEST' });
      return;
    }

    const call = this.calls.get(parsed.data.callId);
    const isCaller = call?.callerId === userId && call.callerSocketId === socket.id;
    const isCallee = call?.calleeId === userId && call.calleeSocketId === socket.id;
    if (!call || !call.accepted || (!isCaller && !isCallee)) {
      this.reply(socket, ack, { ok: false, code: 'INVALID_STATE' });
      return;
    }

    call.connectedAt ??= Date.now();
    this.reply(socket, ack, { ok: true });
  }

  private endRingingCall(
    socket: Socket,
    userId: string,
    payload: unknown,
    role: 'caller' | 'callee',
    reason: 'rejected' | 'cancelled',
    ack?: ActionAck,
  ): void {
    const parsed = callIdSchema.safeParse(payload);
    if (!parsed.success) {
      this.reply(socket, ack, { ok: false, code: 'INVALID_REQUEST' });
      return;
    }

    const call = this.calls.get(parsed.data.callId);
    const authorized = call && (role === 'caller' ? call.callerId === userId : call.calleeId === userId);
    if (!call || !authorized || call.accepted || (role === 'caller' && call.callerSocketId !== socket.id)) {
      this.reply(socket, ack, { ok: false, code: 'INVALID_STATE' });
      return;
    }

    this.finish(call, reason);
    this.reply(socket, ack, { ok: true });
  }

  private hangup(socket: Socket, userId: string, payload: unknown, ack?: ActionAck): void {
    const parsed = callIdSchema.safeParse(payload);
    if (!parsed.success) {
      this.reply(socket, ack, { ok: false, code: 'INVALID_REQUEST' });
      return;
    }

    const call = this.calls.get(parsed.data.callId);
    const isCaller = call?.callerId === userId && call.callerSocketId === socket.id;
    const isCallee = call?.calleeId === userId && call.calleeSocketId === socket.id;
    if (!call || !call.accepted || (!isCaller && !isCallee)) {
      this.reply(socket, ack, { ok: false, code: 'INVALID_STATE' });
      return;
    }

    this.finish(call, 'ended');
    this.reply(socket, ack, { ok: true });
  }

  private relayDescription(socket: Socket, userId: string, payload: unknown, type: 'offer' | 'answer'): void {
    const parsed = descriptionSchema.safeParse(payload);
    if (!parsed.success || parsed.data.description.type !== type) {
      socket.emit('voice:error', { code: 'INVALID_REQUEST' });
      return;
    }

    const call = this.calls.get(parsed.data.callId);
    const targetSocketId = this.signalTarget(call, socket, userId);
    if (!targetSocketId) return;
    this.io.to(targetSocketId).emit(`voice:${type}`, parsed.data);
  }

  private relayCandidate(socket: Socket, userId: string, payload: unknown): void {
    const parsed = candidateSchema.safeParse(payload);
    if (!parsed.success) {
      socket.emit('voice:error', { code: 'INVALID_REQUEST' });
      return;
    }

    const call = this.calls.get(parsed.data.callId);
    const targetSocketId = this.signalTarget(call, socket, userId);
    if (!targetSocketId) return;
    this.io.to(targetSocketId).emit('voice:ice', parsed.data);
  }

  private signalTarget(call: CallSession | undefined, socket: Socket, userId: string): string | null {
    if (!call?.accepted) {
      socket.emit('voice:error', { callId: call?.callId, code: 'INVALID_STATE' });
      return null;
    }

    if (call.callerId === userId && call.callerSocketId === socket.id && call.calleeSocketId) {
      return call.calleeSocketId;
    }
    if (call.calleeId === userId && call.calleeSocketId === socket.id) {
      return call.callerSocketId;
    }

    socket.emit('voice:error', { callId: call.callId, code: 'FORBIDDEN' });
    return null;
  }

  private endCallsForSocket(socketId: string): void {
    for (const call of this.calls.values()) {
      if (call.callerSocketId === socketId || call.calleeSocketId === socketId) {
        this.finish(call, 'disconnected');
      }
    }
  }

  private finish(call: CallSession, reason: EndReason): void {
    if (this.calls.get(call.callId) !== call) return;
    if (call.timer) clearTimeout(call.timer);
    this.calls.delete(call.callId);
    if (this.activeByUser.get(call.callerId) === call.callId) this.activeByUser.delete(call.callerId);
    if (this.activeByUser.get(call.calleeId) === call.callId) this.activeByUser.delete(call.calleeId);
    const connectedAt = call.connectedAt;
    const connectedCallEnded = connectedAt !== undefined && (reason === 'ended' || reason === 'disconnected');
    if (connectedCallEnded || reason === 'rejected' || reason === 'no-answer') {
      const sender = reason === 'rejected' ? call.callee : call.caller;
      const callLabel = call.kind === 'video' ? 'Video call' : 'Voice call';
      const text = connectedCallEnded
        ? `${callLabel} · ${formatCallDuration(Math.floor(Math.max(0, Date.now() - connectedAt) / 1000))}`
        : reason === 'rejected'
          ? `${callLabel} declined`
          : `Missed ${call.kind === 'video' ? 'video' : 'voice'} call`;
      void createSystemMessage(call.conversationId, sender, text).catch((error: unknown) => {
        console.error('Failed to record voice call activity:', error);
      });
    }
    this.io.to(userRoom(call.callerId)).emit('voice:ended', { callId: call.callId, reason });
    this.io.to(userRoom(call.calleeId)).emit('voice:ended', { callId: call.callId, reason });
  }

  private reply<T extends { ok: boolean }>(
    socket: Socket,
    ack: ((result: T) => void) | undefined,
    result: T,
  ): void {
    if (ack) ack(result);
    else if (!result.ok) socket.emit('voice:error', { code: 'SERVER_ERROR' });
  }
}
