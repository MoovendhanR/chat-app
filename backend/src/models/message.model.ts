import { Schema, model, type InferSchemaType, type Types } from 'mongoose';

export const MAX_MESSAGE_LENGTH = 4000;

const attachmentSchema = new Schema(
  {
    url: { type: String, required: true },
    name: { type: String, required: true },
    mimeType: { type: String, required: true },
    size: { type: Number, required: true },
  },
  { _id: false },
);

const messageSchema = new Schema(
  {
    conversationId: { type: Schema.Types.ObjectId, ref: 'Conversation', required: true },
    sender: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    text: { type: String, default: '', maxlength: MAX_MESSAGE_LENGTH },
    attachments: { type: [attachmentSchema], default: [] },
    readBy: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    type: { type: String, enum: ['text', 'system'], default: 'text' },
  },
  { timestamps: true },
);

messageSchema.index({ conversationId: 1, createdAt: -1 });

export type MessageFields = InferSchemaType<typeof messageSchema>;
export type MessageLean = MessageFields & { _id: Types.ObjectId; createdAt: Date };

export const Message = model('Message', messageSchema);
