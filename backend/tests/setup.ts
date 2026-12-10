// Runs in each test worker before any test file is imported, so src/config/env.ts
// parses these values. The real database URI comes from globalSetup via inject().
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-that-is-definitely-at-least-32-chars';
process.env.MONGODB_URI ??= 'mongodb://127.0.0.1:27017/relay-test-placeholder';
process.env.CLIENT_URL = 'http://localhost:5173';

// AI and S3 must look unconfigured regardless of the developer's shell.
for (const key of ['AI_API_KEY', 'S3_BUCKET', 'AWS_REGION', 'AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY']) {
  delete process.env[key];
}
