import type { FastifyInstance } from 'fastify';
import { dataApiHealthy } from '../connectors/payazzure-api.js';
import { env } from '../config/env.js';
import { dbEnabled, dbHealthy } from '../db/pool.js';

export const registerHealthRoutes = (app: FastifyInstance): void => {
  app.get('/health', async () => ({ status: 'ok' }));

  app.get('/ready', async (_req, reply) => {
    const claudeConfigured = env.CLAUDE_API_KEY.length > 0;
    const dataApi = await dataApiHealthy();
    const conversationHistory = dbEnabled() ? await dbHealthy() : 'disabled';

    // Readiness deliberately does NOT include the database. History is an
    // optional enhancement that fails open — gating readiness on it would pull
    // a perfectly functional assistant out of the load balancer over a DB blip.
    const ready = claudeConfigured && dataApi;
    return reply.code(ready ? 200 : 503).send({
      status: ready ? 'ready' : 'not_ready',
      checks: { claudeConfigured, dataApi, conversationHistory },
    });
  });
};
