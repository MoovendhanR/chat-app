import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, inject } from 'vitest';
import { createApp } from '../src/app.js';
import { Conversation } from '../src/models/conversation.model.js';
import { Message } from '../src/models/message.model.js';
import { User } from '../src/models/user.model.js';
import type { PublicUser } from '../src/types/api.js';

export const app = createApp();

export const PASSWORD = 'secret123';

/** Connects to a fresh database for this test file and empties it before each test. */
export function useTestDatabase(): void {
  beforeAll(async () => {
    const dbName = `relay-test-${process.pid}-${Date.now()}`;
    await mongoose.connect(inject('mongoUri'), { dbName });
    await Promise.all([User.init(), Conversation.init(), Message.init()]);
  });

  beforeEach(async () => {
    await Promise.all([User.deleteMany({}), Conversation.deleteMany({}), Message.deleteMany({})]);
  });

  afterAll(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
}

export type TestUser = {
  agent: ReturnType<typeof request.agent>;
  user: PublicUser;
  /** Raw `jwt=...` cookie, for clients other than the supertest agent. */
  cookie: string;
};

/** Signs up a user and returns a supertest agent that carries their cookie. */
export async function signup(username: string, fullName?: string): Promise<TestUser> {
  const agent = request.agent(app);
  const res = await agent
    .post('/api/auth/signup')
    .send({ fullName: fullName ?? username[0]!.toUpperCase() + username.slice(1), username, password: PASSWORD, confirmPassword: PASSWORD })
    .expect(201);
  const setCookie = ([] as string[]).concat(res.headers['set-cookie'] ?? []);
  const cookie = setCookie.find((c) => c.startsWith('jwt='))?.split(';')[0] ?? '';
  return { agent, user: res.body as PublicUser, cookie };
}
