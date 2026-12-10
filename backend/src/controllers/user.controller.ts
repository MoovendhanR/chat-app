import type { Request, Response } from 'express';
import { currentUser } from '../middleware/protectRoute.js';
import { PUBLIC_USER_FIELDS, User, type UserLean } from '../models/user.model.js';
import type { SearchUsersQuery, UpdateMeInput } from '../schemas/user.schemas.js';
import { toPublicUser } from '../services/serializers.js';
import { HttpError } from '../utils/HttpError.js';

const SEARCH_LIMIT = 20;

const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export async function updateMe(req: Request, res: Response) {
  const me = currentUser(req);
  const input = req.body as UpdateMeInput;

  const $set: Record<string, string> = {};
  const $unset: Record<string, ''> = {};
  if (input.fullName !== undefined) $set.fullName = input.fullName;
  for (const key of ['bio', 'avatarUrl'] as const) {
    const value = input[key];
    if (value === undefined) continue;
    if (value === null || value === '') $unset[key] = '';
    else $set[key] = value;
  }

  const update: Record<string, unknown> = {};
  if (Object.keys($set).length > 0) update.$set = $set;
  if (Object.keys($unset).length > 0) update.$unset = $unset;

  const updated = await User.findByIdAndUpdate(me._id, update, { new: true, runValidators: true }).lean<UserLean>();
  if (!updated) throw HttpError.unauthorized();
  res.json(toPublicUser(updated));
}

export async function searchUsers(req: Request, res: Response) {
  const me = currentUser(req);
  const { search } = req.query as unknown as SearchUsersQuery;

  const filter: Record<string, unknown> = { _id: { $ne: me._id } };
  if (search) {
    const pattern = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ username: pattern }, { fullName: pattern }];
  }

  const users = await User.find(filter)
    .select(PUBLIC_USER_FIELDS)
    .sort({ username: 1 })
    .limit(SEARCH_LIMIT)
    .lean<UserLean[]>();
  res.json(users.map(toPublicUser));
}
