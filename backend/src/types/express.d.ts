import type { UserLean } from '../models/user.model.js';

declare global {
  namespace Express {
    interface Request {
      /** Set by protectRoute; the authenticated user without the password hash. */
      user?: UserLean;
    }
  }
}

export {};
