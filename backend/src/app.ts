import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import { corsOrigins, env } from './config/env.js';
import { registerAuthRoutes } from './routes/auth.js';
import { registerChatRoutes } from './routes/chat.js';
import { registerConversationRoutes } from './routes/conversations.js';
import { registerHealthRoutes } from './routes/health.js';

/** Build and configure the Fastify app (plugins + routes). */
export const buildApp = async (): Promise<FastifyInstance> => {
  const app = Fastify({
    logger: {
      level: env.LOG_LEVEL,
      ...(env.NODE_ENV === 'development'
        ? {
            transport: {
              target: 'pino-pretty',
              options: { colorize: true, translateTime: 'SYS:HH:MM:ss', ignore: 'pid,hostname' },
            },
          }
        : {}),
    },
    bodyLimit: 1_000_000, // 1 MB — chat messages are small
    trustProxy: true,
  });

  await app.register(helmet, { contentSecurityPolicy: false });
  await app.register(cors, {
    origin: corsOrigins.includes('*') ? true : corsOrigins,
    // DELETE is needed by the conversation-history routes. Without it the
    // browser preflight fails while curl works fine — easy to miss.
    methods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  });
  await app.register(rateLimit, {
    max: env.RATE_LIMIT_MAX,
    timeWindow: env.RATE_LIMIT_WINDOW,
  });

  // All backend routes (health included) live under the /agent base path.
  await app.register(
    async (agent) => {
      registerHealthRoutes(agent);
      registerAuthRoutes(agent);
      registerChatRoutes(agent);
      registerConversationRoutes(agent);
    },
    { prefix: '/agent' },
  );

  return app;
};
