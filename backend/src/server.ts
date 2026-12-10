import { createServer } from 'node:http';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { connectDB, disconnectDB } from './db.js';
import { closeSocketServer, createSocketServer } from './socket/index.js';

const SHUTDOWN_TIMEOUT_MS = 10_000;

async function main() {
  await connectDB(env.MONGODB_URI);

  const httpServer = createServer(createApp());
  const io = createSocketServer(httpServer);

  httpServer.listen(env.PORT, () => {
    console.log(`Relay API listening on port ${env.PORT} (${env.NODE_ENV})`);
  });

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`${signal} received, shutting down...`);
    setTimeout(() => {
      console.error('Forced shutdown after timeout');
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS).unref();

    try {
      await closeSocketServer(io); // also closes the HTTP server
      await disconnectDB();
      process.exit(0);
    } catch (error) {
      console.error('Error during shutdown:', error);
      process.exit(1);
    }
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch((error) => {
  console.error('Failed to start server:', error);
  process.exit(1);
});
