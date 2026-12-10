import { rm } from 'node:fs/promises';
import path from 'node:path';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { UPLOAD_DIR } from '../src/lib/storage.js';
import { app, signup, useTestDatabase } from './helpers.js';

useTestDatabase();

const created: string[] = [];

afterAll(async () => {
  await Promise.all(created.map((url) => rm(path.join(UPLOAD_DIR, path.basename(url)), { force: true })));
});

describe('uploads (local disk)', () => {
  it('stores an allowed file under a random name and serves it', async () => {
    const ana = await signup('ana');
    const res = await ana.agent
      .post('/api/uploads')
      .attach('file', Buffer.from('hello relay'), { filename: 'notes.txt', contentType: 'text/plain' })
      .expect(201);
    created.push(res.body.url);

    expect(res.body).toMatchObject({ name: 'notes.txt', mimeType: 'text/plain', size: 11 });
    expect(res.body.url).toMatch(/^\/uploads\/[a-f0-9-]{36}\.txt$/);

    const file = await request(app).get(res.body.url).expect(200);
    expect(file.text).toBe('hello relay');
    expect(file.headers['content-disposition']).toMatch(/attachment/);
  });

  it('rejects disallowed types and missing files', async () => {
    const ana = await signup('ana');
    const bad = await ana.agent
      .post('/api/uploads')
      .attach('file', Buffer.from('<svg/>'), { filename: 'x.svg', contentType: 'image/svg+xml' })
      .expect(400);
    expect(bad.body.error.code).toBe('UNSUPPORTED_FILE_TYPE');

    await ana.agent.post('/api/uploads').expect(400);
    await request(app).get('/uploads/does-not-exist.png').expect(404);
  });
});
