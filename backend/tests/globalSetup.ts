import { existsSync } from 'node:fs';
import type { TestProject } from 'vitest/node';

const WINDOWS_MONGOD = 'C:\\Program Files\\MongoDB\\Server\\8.0\\bin\\mongod.exe';
/** Matches the local 8.0 install, so CI tests against the same server line. */
const DOWNLOAD_VERSION = '8.0.12';

/** Starts one in-memory MongoDB for the whole run and hands its URI to the tests. */
export default async function setup(project: TestProject) {
  // Prefer a locally installed mongod (no download). Elsewhere, e.g. CI on Linux,
  // mongodb-memory-server downloads a pinned 8.0 binary.
  if (!process.env.MONGOMS_SYSTEM_BINARY && existsSync(WINDOWS_MONGOD)) {
    process.env.MONGOMS_SYSTEM_BINARY = WINDOWS_MONGOD;
    // The local binary's version is whatever is installed; don't warn about it.
    process.env.MONGOMS_SYSTEM_BINARY_VERSION_CHECK ??= 'false';
  }
  if (!process.env.MONGOMS_SYSTEM_BINARY) {
    process.env.MONGOMS_VERSION ??= DOWNLOAD_VERSION;
  }

  // Imported after the env is set so the config is picked up.
  const { MongoMemoryServer } = await import('mongodb-memory-server');
  const mongod = await MongoMemoryServer.create();
  project.provide('mongoUri', mongod.getUri());

  return async () => {
    await mongod.stop();
  };
}

declare module 'vitest' {
  export interface ProvidedContext {
    mongoUri: string;
  }
}
