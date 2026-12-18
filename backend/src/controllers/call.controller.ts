import type { Request, Response } from 'express';
import { Types } from 'mongoose';
import { Conversation } from '../models/conversation.model.js';
import { Message } from '../models/message.model.js';
import { PUBLIC_USER_FIELDS, User } from '../models/user.model.js';
import { currentUser } from '../middleware/protectRoute.js';
import type { ListCallsQuery } from '../schemas/conversation.schemas.js';
import { toPublicUser, type UserShape } from '../services/serializers.js';

type CallHistoryMessage = {
  _id: Types.ObjectId;
  conversationId: Types.ObjectId;
  sender: (UserShape & { _id: Types.ObjectId }) | null;
  text: string;
  createdAt: Date;
};

function callStatus(text: string): {
  status: 'completed' | 'missed' | 'declined';
  duration?: string;
  kind: 'audio' | 'video';
} | null {
  const kind =
    text.startsWith('Video call') || text === 'Video call declined' || text === 'Missed video call'
      ? 'video'
      : text.startsWith('Voice call') || text === 'Voice call declined' || text === 'Missed voice call'
        ? 'audio'
        : null;
  if (!kind) return null;
  if (text === `Missed ${kind === 'video' ? 'video' : 'voice'} call`) return { status: 'missed', kind };
  if (text === `${kind === 'video' ? 'Video' : 'Voice'} call declined`) return { status: 'declined', kind };
  const completed = new RegExp(`^${kind === 'video' ? 'Video' : 'Voice'} call · ((?:\\d{2}:)?\\d{2}:\\d{2})$`).exec(text);
  return completed ? { status: 'completed', duration: completed[1], kind } : null;
}

export async function list(req: Request, res: Response) {
  const myId = String(currentUser(req)._id);
  const { before, limit, search } = req.query as unknown as ListCallsQuery;
  const conversations = await Conversation.find({ type: 'direct', participants: myId })
    .select('_id participants')
    .lean<{ _id: Types.ObjectId; participants: Types.ObjectId[] }[]>();

  const peersByConversation = new Map(
    conversations.map((conversation) => [
      String(conversation._id),
      conversation.participants.map(String).find((participantId) => participantId !== myId),
    ]),
  );
  const peerIds = [...new Set([...peersByConversation.values()].filter((id): id is string => !!id))];
  const peers = await User.find({ _id: { $in: peerIds } }).select(PUBLIC_USER_FIELDS).lean<UserShape[]>();
  const peerById = new Map(peers.map((peer) => [String(peer._id), peer]));
  const searchTerm = search.toLocaleLowerCase();
  const matchingConversationIds = [...peersByConversation.entries()]
    .filter(([, peerId]) => {
      if (!peerId || !searchTerm) return !!peerId;
      const peer = peerById.get(peerId);
      return !!peer && `${peer.fullName} ${peer.username}`.toLocaleLowerCase().includes(searchTerm);
    })
    .map(([conversationId]) => new Types.ObjectId(conversationId));

  if (matchingConversationIds.length === 0) {
    res.json({ calls: [], nextCursor: null });
    return;
  }

  const filter: Record<string, unknown> = {
    conversationId: { $in: matchingConversationIds },
    type: 'system',
    $or: [
      { text: /^Voice call · / },
      { text: /^Video call · / },
      { text: 'Voice call declined' },
      { text: 'Video call declined' },
      { text: 'Missed voice call' },
      { text: 'Missed video call' },
    ],
  };
  if (before) filter.createdAt = { $lt: new Date(before) };

  const messages = await Message.find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit + 1)
    .populate({ path: 'sender', select: PUBLIC_USER_FIELDS })
    .lean<CallHistoryMessage[]>();

  const hasMore = messages.length > limit;
  const page = hasMore ? messages.slice(0, limit) : messages;
  const calls = page.flatMap((message) => {
    const status = callStatus(message.text);
    const peerId = peersByConversation.get(String(message.conversationId));
    const peer = peerId ? peerById.get(peerId) : undefined;
    if (!status || !peer || !message.sender) return [];

    const senderIsMe = String(message.sender._id) === myId;
    const direction = status.status === 'declined' ? (senderIsMe ? 'incoming' : 'outgoing') : senderIsMe ? 'outgoing' : 'incoming';
    return [{
      id: String(message._id),
      conversationId: String(message.conversationId),
      peer: toPublicUser(peer),
      direction,
      ...status,
      createdAt: message.createdAt.toISOString(),
    }];
  });
  const oldest = page[page.length - 1];
  res.json({
    calls,
    nextCursor: hasMore && oldest ? oldest.createdAt.toISOString() : null,
  });
}
