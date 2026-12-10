import type { Request, Response } from 'express';
import { currentUser } from '../middleware/protectRoute.js';
import { buildDirectKey, Conversation } from '../models/conversation.model.js';
import { Message } from '../models/message.model.js';
import { User } from '../models/user.model.js';
import type { GroupConversationInput } from '../schemas/conversation.schemas.js';
import {
  broadcastConversation,
  broadcastConversationFor,
  getConversation,
  listConversations,
  requireMembership,
} from '../services/conversation.service.js';
import { createSystemMessage } from '../services/message.service.js';
import { joinUsersToConversation, removeUserFromConversation } from '../socket/emitter.js';
import { HttpError } from '../utils/HttpError.js';

type ConversationDoc = Awaited<ReturnType<typeof requireMembership>>;

function requireGroupAdmin(conversation: ConversationDoc, userId: string): void {
  if (conversation.type !== 'group') {
    throw HttpError.badRequest('Only group conversations support this', 'NOT_A_GROUP');
  }
  if (!conversation.admins.some((id) => id.equals(userId))) {
    throw HttpError.forbidden('Only group admins can do this', 'NOT_ADMIN');
  }
}

/** "Ana", "Ana and Ravi", "Ana, Ravi and Mira" */
function formatNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** Looks up users by id, preserving order; 404 if any is missing. */
async function findUsersOrThrow(ids: string[]) {
  const users = await User.find({ _id: { $in: ids } }).select('fullName').lean();
  if (users.length !== ids.length) throw HttpError.notFound('One or more users were not found', 'USER_NOT_FOUND');
  const byId = new Map(users.map((u) => [String(u._id), u]));
  return ids.map((id) => byId.get(id)!);
}

export async function list(req: Request, res: Response) {
  res.json(await listConversations(String(currentUser(req)._id)));
}

export async function createDirect(req: Request, res: Response) {
  const myId = String(currentUser(req)._id);
  const { userId } = req.body as { userId: string };

  if (userId === myId) throw HttpError.badRequest('You cannot start a chat with yourself', 'INVALID_PARTICIPANT');
  if (!(await User.exists({ _id: userId }))) throw HttpError.notFound('User not found', 'USER_NOT_FOUND');

  const directKey = buildDirectKey(myId, userId);
  const existing = await Conversation.findOne({ directKey }).select('_id').lean();
  if (existing) {
    res.json(await getConversation(existing._id, myId));
    return;
  }

  let conversationId;
  try {
    const created = await Conversation.create({
      type: 'direct',
      participants: [myId, userId],
      admins: [],
      createdBy: myId,
      directKey,
    });
    conversationId = created._id;
  } catch (error) {
    // Two requests raced to create the same chat; the unique directKey picked a winner.
    if ((error as { code?: number }).code !== 11000) throw error;
    const winner = await Conversation.findOne({ directKey }).select('_id').lean();
    if (!winner) throw error;
    res.json(await getConversation(winner._id, myId));
    return;
  }

  joinUsersToConversation([myId, userId], String(conversationId));
  res.status(201).json(await broadcastConversationFor(conversationId, myId));
}

export async function createGroup(req: Request, res: Response) {
  const me = currentUser(req);
  const myId = String(me._id);
  const { name, memberIds } = req.body as GroupConversationInput;

  const others = [...new Set(memberIds)].filter((id) => id !== myId);
  if (others.length < 2) {
    throw HttpError.badRequest('A group needs at least 2 other members', 'VALIDATION_ERROR');
  }
  await findUsersOrThrow(others);

  const conversation = await Conversation.create({
    type: 'group',
    name,
    participants: [myId, ...others],
    admins: [myId],
    createdBy: myId,
  });
  const conversationId = String(conversation._id);

  await createSystemMessage(conversationId, me, `${me.fullName} created the group "${name}"`);
  joinUsersToConversation([myId, ...others], conversationId);
  res.status(201).json(await broadcastConversationFor(conversationId, myId));
}

export async function rename(req: Request, res: Response) {
  const me = currentUser(req);
  const myId = String(me._id);
  const { id } = req.params as { id: string };
  const { name } = req.body as { name: string };

  const conversation = await requireMembership(id, myId);
  requireGroupAdmin(conversation, myId);

  if (conversation.name !== name) {
    await Conversation.updateOne({ _id: id }, { $set: { name } });
    await createSystemMessage(id, me, `${me.fullName} renamed the group to "${name}"`);
  }
  res.json(await broadcastConversationFor(id, myId));
}

export async function addMembers(req: Request, res: Response) {
  const me = currentUser(req);
  const myId = String(me._id);
  const { id } = req.params as { id: string };
  const { userIds } = req.body as { userIds: string[] };

  const conversation = await requireMembership(id, myId);
  requireGroupAdmin(conversation, myId);

  const current = new Set(conversation.participants.map(String));
  const newIds = [...new Set(userIds)].filter((userId) => !current.has(userId));
  if (newIds.length === 0) {
    res.json(await getConversation(id, myId));
    return;
  }

  const users = await findUsersOrThrow(newIds);
  await Conversation.updateOne({ _id: id }, { $addToSet: { participants: { $each: newIds } } });
  // Existing members get message:new; new members see it as lastMessage in the upsert.
  await createSystemMessage(id, me, `${me.fullName} added ${formatNames(users.map((u) => u.fullName))}`);
  joinUsersToConversation(newIds, id);
  res.json(await broadcastConversationFor(id, myId));
}

export async function removeMember(req: Request, res: Response) {
  const me = currentUser(req);
  const myId = String(me._id);
  const { id, userId } = req.params as { id: string; userId: string };
  const leaving = userId === myId;

  const conversation = await requireMembership(id, myId);
  if (conversation.type !== 'group') {
    throw HttpError.badRequest('Only group conversations support this', 'NOT_A_GROUP');
  }
  let targetName = me.fullName;
  if (!leaving) {
    requireGroupAdmin(conversation, myId);
    if (!conversation.participants.some((p) => p.equals(userId))) {
      throw HttpError.notFound('That user is not a member of this group', 'NOT_A_MEMBER');
    }
    const target = await User.findById(userId).select('fullName').lean();
    targetName = target?.fullName ?? 'a member';
  }

  await Conversation.updateOne({ _id: id }, { $pull: { participants: userId, admins: userId } });
  removeUserFromConversation(userId, id);

  const updated = await Conversation.findById(id).select('participants admins').lean();
  if (!updated || updated.participants.length === 0) {
    // Last member left: nothing to keep.
    await Promise.all([Conversation.deleteOne({ _id: id }), Message.deleteMany({ conversationId: id })]);
    res.status(204).end();
    return;
  }
  if (updated.admins.length === 0) {
    // Never leave a group without an admin: promote the longest-standing member.
    await Conversation.updateOne({ _id: id }, { $addToSet: { admins: updated.participants[0] } });
  }

  await createSystemMessage(id, me, leaving ? `${me.fullName} left` : `${me.fullName} removed ${targetName}`);

  if (leaving) {
    await broadcastConversation(id, myId);
    res.status(204).end();
    return;
  }
  res.json(await broadcastConversationFor(id, myId));
}
