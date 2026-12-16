export const qk = {
  me: ['me'] as const,
  conversations: ['conversations'] as const,
  calls: (search: string) => ['calls', search] as const,
  messages: (conversationId: string) => ['messages', conversationId] as const,
  users: (search: string) => ['users', search] as const,
  aiStatus: ['ai-status'] as const,
};
