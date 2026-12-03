import { buildApp } from './app.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { closePool, dbEnabled } from './db/pool.js';
import { flushConversationQueue } from './services/conversation-store.js';
import { startSessionSweeper } from './services/session-memory.js';

const start = async (): Promise<void> => {
  const app = await buildApp();
  const sweeper = startSessionSweeper();

  const shutdown = async (signal: string): Promise<void> => {
    logger.info({ signal }, 'shutting down');
    clearInterval(sweeper);
    // Bounded: SIGTERM must not hang because the database is unreachable.
    await flushConversationQueue(2000);
    await app.close();
    await closePool();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  try {
    await app.listen({ port: env.PORT, host: '127.0.0.1' });
    logger.info(
      { conversationHistory: dbEnabled() ? 'enabled' : 'disabled' },
      `PayAzzure assistant BE listening on :${env.PORT}`,
    );
  } catch (err) {
    logger.error({ err }, 'failed to start');
    process.exit(1);
  }
};

void start();
