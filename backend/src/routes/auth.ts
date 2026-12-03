import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { login, PayAzzureApiError } from '../connectors/payazzure-api.js';

const loginSchema = z.object({
  access_code: z.string().min(1),
  username: z.string().min(1),
  password: z.string().min(1),
});

/**
 * Auth proxy. The frontend already posts { access_code, username, password }
 * and expects { access_token, token_type } — we proxy to the data API's login
 * and return the same shape unchanged, so only the base URL changes for the FE.
 */
export const registerAuthRoutes = (app: FastifyInstance): void => {
  app.post('/v1/auth/login', async (request, reply) => {
    const parsed = loginSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid login payload' });
    }

    try {
      const result = await login(parsed.data);
      return reply.send(result);
    } catch (err) {
      if (err instanceof PayAzzureApiError) {
        const status = err.status === 401 || err.status === 403 ? 401 : err.status;
        return reply.code(status >= 400 && status < 600 ? status : 502).send({
          error: err.status === 401 || err.status === 403 ? 'Invalid credentials' : 'Login failed',
          detail: err.detail,
        });
      }
      return reply.code(502).send({ error: 'Login failed' });
    }
  });
};
