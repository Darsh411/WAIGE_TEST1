import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { requireAuth } from '../hooks/auth.js';
import { requireVerifiedToken } from '../hooks/verify-token.js';
import { dbEnabled } from '../db/pool.js';
import {
  deleteAllConversations,
  deleteConversation,
  listConversations,
  loadConversation,
} from '../services/conversation-store.js';

/**
 * Conversation history endpoints.
 *
 * `employeeId` is taken ONLY from the verified token — never from the body,
 * query or path — and every store call takes it as its first argument, so
 * there is no way to reach these rows without it.
 *
 * Not-found and not-owned return the SAME 404. Distinguishing them would make
 * the endpoint an existence oracle for other employees' conversation ids.
 *
 * Read deadlines live in the store, not here, so every read is bounded whether
 * or not a route remembers to wrap it.
 */

const paramsSchema = z.object({ id: z.string().uuid() });

export const registerConversationRoutes = (app: FastifyInstance): void => {
  const guarded = { preHandler: [requireAuth, requireVerifiedToken] };

  app.get(
    '/v1/assistant/conversations',
    guarded,
    async (request: FastifyRequest, reply: FastifyReply) => {
      const employee = request.employee!;
      if (!dbEnabled()) return reply.send({ enabled: false, conversations: [] });

      const conversations = await listConversations(employee.employeeId);
      // `enabled` lets the UI hide the history rail entirely rather than
      // rendering a broken one.
      return reply.send({ enabled: true, conversations });
    },
  );

  app.get(
    '/v1/assistant/conversations/:id',
    guarded,
    async (request: FastifyRequest, reply: FastifyReply) => {
      const employee = request.employee!;
      const parsed = paramsSchema.safeParse(request.params);
      if (!parsed.success) return reply.code(400).send({ error: 'Invalid conversation id' });
      if (!dbEnabled()) return reply.code(404).send({ error: 'Not found' });

      const detail = await loadConversation(employee.employeeId, parsed.data.id);
      if (!detail) return reply.code(404).send({ error: 'Not found' });

      request.log.info(
        { employeeId: employee.employeeId, conversationId: detail.conversationId },
        'conversation.read',
      );
      return reply.send(detail);
    },
  );

  app.delete(
    '/v1/assistant/conversations/:id',
    guarded,
    async (request: FastifyRequest, reply: FastifyReply) => {
      const employee = request.employee!;
      const parsed = paramsSchema.safeParse(request.params);
      if (!parsed.success) return reply.code(400).send({ error: 'Invalid conversation id' });
      if (!dbEnabled()) return reply.code(503).send({ error: 'History is unavailable' });

      const removed = await deleteConversation(employee.employeeId, parsed.data.id);
      if (!removed) return reply.code(404).send({ error: 'Not found' });

      request.log.info(
        { employeeId: employee.employeeId, conversationId: parsed.data.id },
        'conversation.deleted',
      );
      return reply.code(204).send();
    },
  );

  app.delete(
    '/v1/assistant/conversations',
    guarded,
    async (request: FastifyRequest, reply: FastifyReply) => {
      const employee = request.employee!;
      if (!dbEnabled()) return reply.code(503).send({ error: 'History is unavailable' });

      const ok = await deleteAllConversations(employee.employeeId);
      if (!ok) return reply.code(503).send({ error: 'History is unavailable' });

      request.log.info({ employeeId: employee.employeeId }, 'conversation.deleted_all');
      return reply.code(204).send();
    },
  );
};
