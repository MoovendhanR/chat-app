import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { app, signup, useTestDatabase } from './helpers.js';

useTestDatabase();

describe('ai (no AI_API_KEY)', () => {
  it('reports AI as disabled', async () => {
    const ana = await signup('ana');
    const res = await ana.agent.get('/api/ai/status').expect(200);
    expect(res.body).toEqual({ enabled: false });
  });

  it('returns 503 AI_DISABLED for smart replies and summaries', async () => {
    const ana = await signup('ana');
    const ravi = await signup('ravi');
    const chat = await ana.agent.post('/api/conversations/direct').send({ userId: ravi.user._id }).expect(201);

    const replies = await ana.agent.post('/api/ai/smart-replies').send({ conversationId: chat.body._id }).expect(503);
    expect(replies.body.error.code).toBe('AI_DISABLED');

    const summary = await ana.agent.post('/api/ai/summary').send({ conversationId: chat.body._id }).expect(503);
    expect(summary.body.error.code).toBe('AI_DISABLED');
  });

  it('still requires authentication', async () => {
    await request(app).get('/api/ai/status').expect(401);
  });
});
