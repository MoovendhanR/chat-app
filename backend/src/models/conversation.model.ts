import { Schema, model, type InferSchemaType, type Types } from 'mongoose';

const conversationSchema = new Schema(
  {
    type: { type: String, enum: ['direct', 'group'], required: true },
    participants: [{ type: Schema.Types.ObjectId, ref: 'User', required: true }],
    name: { type: String, trim: true, maxlength: 60 },
    admins: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    // Sorted participant ids joined by ":"; guarantees one direct chat per pair.
    directKey: { type: String, unique: true, sparse: true },
    lastMessage: { type: Schema.Types.ObjectId, ref: 'Message' },
  },
  { timestamps: true },
);

conversationSchema.index({ participants: 1, updatedAt: -1 });

export type ConversationFields = InferSchemaType<typeof conversationSchema>;
export type ConversationLean = ConversationFields & { _id: Types.ObjectId };

export const Conversation = model('Conversation', conversationSchema);

export function buildDirectKey(a: string, b: string): string {
  return [a, b].sort().join(':');
}
