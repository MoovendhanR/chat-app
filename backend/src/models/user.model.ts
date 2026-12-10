import { Schema, model, type InferSchemaType, type Types } from 'mongoose';

export const USERNAME_PATTERN = /^[a-z0-9_]{3,20}$/;

/** Fields that make up a PublicUser; use as a `select`/`populate` projection. */
export const PUBLIC_USER_FIELDS = '_id fullName username avatarUrl bio lastSeen';

const userSchema = new Schema(
  {
    fullName: { type: String, required: true, trim: true, maxlength: 50 },
    username: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      match: USERNAME_PATTERN,
    },
    password: { type: String, required: true, select: false },
    avatarUrl: { type: String },
    bio: { type: String, maxlength: 160 },
    lastSeen: { type: Date, default: Date.now },
  },
  { timestamps: true },
);

export type UserFields = InferSchemaType<typeof userSchema>;
export type UserLean = UserFields & { _id: Types.ObjectId };

export const User = model('User', userSchema);
