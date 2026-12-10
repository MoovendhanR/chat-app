import bcrypt from 'bcryptjs';
import type { Request, Response } from 'express';
import { currentUser } from '../middleware/protectRoute.js';
import { User } from '../models/user.model.js';
import type { LoginInput, SignupInput } from '../schemas/auth.schemas.js';
import { toPublicUser } from '../services/serializers.js';
import { HttpError } from '../utils/HttpError.js';
import { clearAuthCookie, setAuthCookie } from '../utils/token.js';

const BCRYPT_COST = 10;
// Compared against when the username does not exist, so both failure paths cost the same.
const DUMMY_HASH = bcrypt.hashSync('relay-timing-equaliser', BCRYPT_COST);

export async function signup(req: Request, res: Response) {
  const { fullName, username, password } = req.body as SignupInput;

  if (await User.exists({ username })) {
    throw HttpError.conflict('Username is already taken', 'USERNAME_TAKEN');
  }

  const user = await User.create({
    fullName,
    username,
    password: await bcrypt.hash(password, BCRYPT_COST),
  });

  setAuthCookie(res, String(user._id));
  res.status(201).json(toPublicUser(user));
}

export async function login(req: Request, res: Response) {
  const { username, password } = req.body as LoginInput;

  const user = await User.findOne({ username }).select('+password');
  const passwordOk = await bcrypt.compare(password, user?.password ?? DUMMY_HASH);
  if (!user || !passwordOk) {
    // Same message for unknown users and wrong passwords.
    throw new HttpError(401, 'INVALID_CREDENTIALS', 'Invalid username or password');
  }

  setAuthCookie(res, String(user._id));
  res.json(toPublicUser(user));
}

export function logout(_req: Request, res: Response) {
  clearAuthCookie(res);
  res.status(204).end();
}

export function me(req: Request, res: Response) {
  res.json(toPublicUser(currentUser(req)));
}
