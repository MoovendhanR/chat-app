import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { app, PASSWORD, signup, useTestDatabase } from './helpers.js';

useTestDatabase();

describe('health', () => {
  it('reports ok without auth', async () => {
    const res = await request(app).get('/api/health').expect(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('answers unknown API routes with the ApiError shape', async () => {
    const res = await request(app).get('/api/nope').expect(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });
});

describe('auth', () => {
  it('signs up, sets an httpOnly cookie and never returns the password', async () => {
    const res = await request(app)
      .post('/api/auth/signup')
      .send({ fullName: 'Ana Silva', username: 'Ana_S', password: PASSWORD, confirmPassword: PASSWORD })
      .expect(201);

    expect(res.body).toMatchObject({ fullName: 'Ana Silva', username: 'ana_s' });
    expect(res.body._id).toMatch(/^[a-f\d]{24}$/);
    expect(typeof res.body.lastSeen).toBe('string');
    expect(res.body).not.toHaveProperty('password');

    const cookie = ([] as string[]).concat(res.headers['set-cookie'] ?? []).find((c) => c.startsWith('jwt='));
    expect(cookie).toBeDefined();
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
  });

  it('rejects a taken username (case-insensitive) with 409', async () => {
    await signup('ravi');
    const res = await request(app)
      .post('/api/auth/signup')
      .send({ fullName: 'Other', username: 'RAVI', password: PASSWORD, confirmPassword: PASSWORD })
      .expect(409);
    expect(res.body.error.code).toBe('USERNAME_TAKEN');
  });

  it('returns 400 VALIDATION_ERROR for bad input', async () => {
    const mismatch = await request(app)
      .post('/api/auth/signup')
      .send({ fullName: 'Ana', username: 'ana', password: PASSWORD, confirmPassword: 'different' })
      .expect(400);
    expect(mismatch.body.error.code).toBe('VALIDATION_ERROR');
    expect(mismatch.body.error.message).toMatch(/confirmPassword/);

    const badUsername = await request(app)
      .post('/api/auth/signup')
      .send({ fullName: 'Ana', username: 'a!', password: PASSWORD, confirmPassword: PASSWORD })
      .expect(400);
    expect(badUsername.body.error.code).toBe('VALIDATION_ERROR');

    const missing = await request(app).post('/api/auth/login').send({}).expect(400);
    expect(missing.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('logs in with valid credentials', async () => {
    await signup('mira');
    const res = await request(app).post('/api/auth/login').send({ username: 'Mira', password: PASSWORD }).expect(200);
    expect(res.body.username).toBe('mira');
    expect(res.headers['set-cookie']).toBeDefined();
  });

  it('does not reveal whether a username exists', async () => {
    await signup('mira');
    const wrongPassword = await request(app)
      .post('/api/auth/login')
      .send({ username: 'mira', password: 'wrong-password' })
      .expect(401);
    const unknownUser = await request(app)
      .post('/api/auth/login')
      .send({ username: 'nobody', password: 'wrong-password' })
      .expect(401);
    expect(wrongPassword.body).toEqual(unknownUser.body);
    expect(wrongPassword.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('returns the current user from /me and 401 after logout', async () => {
    const { agent, user } = await signup('leo');
    const me = await agent.get('/api/auth/me').expect(200);
    expect(me.body).toEqual(user);

    await agent.post('/api/auth/logout').expect(204);
    const after = await agent.get('/api/auth/me').expect(401);
    expect(after.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('rejects requests without a cookie', async () => {
    const res = await request(app).get('/api/auth/me').expect(401);
    expect(res.body).toEqual({ error: { code: 'UNAUTHENTICATED', message: expect.any(String) } });
  });
});
