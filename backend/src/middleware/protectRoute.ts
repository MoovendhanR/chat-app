import { User, type UserLean } from '../models/user.model.js';
import { HttpError } from '../utils/HttpError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { AUTH_COOKIE, verifyToken } from '../utils/token.js';

/** Requires a valid `jwt` cookie and loads the user onto `req.user`. */
export const protectRoute = asyncHandler(async (req, _res, next) => {
  const userId = verifyToken(req.cookies?.[AUTH_COOKIE]);
  if (!userId) throw HttpError.unauthorized();

  const user = await User.findById(userId).lean<UserLean>();
  if (!user) throw HttpError.unauthorized();

  req.user = user;
  next();
});

/** The authenticated user; only call from handlers mounted behind protectRoute. */
export function currentUser(req: { user?: UserLean }): UserLean {
  if (!req.user) throw HttpError.unauthorized();
  return req.user;
}
