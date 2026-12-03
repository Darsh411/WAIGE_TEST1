import { randomUUID } from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { corsOrigins } from '../config/env.js';
import { requireAuth } from '../hooks/auth.js';
import { runChatTurn } from '../ai/orchestrator.js';
import { hasSession, sessionKey } from '../services/session-memory.js';
import { conversationExists } from '../services/conversation-store.js';
import type { ChatEvent } from '../types/index.js';

/**
 * Does this employee own this conversation? Checks live memory first (free),
 * then storage. Both lookups are employee-scoped, so a foreign id simply
 * misses rather than matching someone else's thread.
 */
const ownsConversation = async (employeeId: string, conversationId: string): Promise<boolean> =>
  hasSession(sessionKey(employeeId, conversationId)) ||
  (await conversationExists(employeeId, conversationId));

/**
 * Note the absence of `history`. The transcript is read from storage using the
 * caller's own employee id, so there is no request field a caller could use to
 * fabricate an assistant turn. An older client that still posts one is
 * unaffected — zod strips unknown keys.
 */
const bodySchema = z.object({
  // No length cap. Fastify's 1 MB body limit is the remaining backstop.
  message: z.string().min(1),
  // UUID-only: the client never mints one, it only echoes back what the server
  // sent in the `done` event.
  conversationId: z.string().uuid().optional(),
});

/** Resolve the CORS origin header value for a hijacked (raw) SSE response. */
const resolveCorsOrigin = (request: FastifyRequest): string | undefined => {
  const origin = request.headers.origin;
  if (!origin) return undefined;
  if (corsOrigins.includes(origin) || corsOrigins.includes('*')) return origin;
  return undefined;
};

export const registerChatRoutes = (app: FastifyInstance): void => {
  app.post(
    '/v1/assistant/chat',
    { preHandler: requireAuth },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const employee = request.employee;
      if (!employee) {
        return reply.code(401).send({ error: 'Unauthenticated' });
      }

      const parsed = bodySchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: 'Invalid chat payload' });
      }

      // Ownership binding. A supplied conversation id is only honoured if this
      // employee already owns it; otherwise we silently start a fresh thread.
      // Deliberately not a 403 — that would confirm the id exists and turn the
      // endpoint into an existence oracle.
      const requested = parsed.data.conversationId;
      let conversationId = requested ?? randomUUID();
      if (requested && !(await ownsConversation(employee.employeeId, requested))) {
        request.log.warn(
          { employeeId: employee.employeeId, requested },
          'conversation id not owned by caller — starting a new conversation',
        );
        conversationId = randomUUID();
      }
      const key = sessionKey(employee.employeeId, conversationId);

      // Take over the socket and stream Server-Sent Events.
      reply.hijack();
      const res = reply.raw;
      const corsOrigin = resolveCorsOrigin(request);
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
        ...(corsOrigin ? { 'Access-Control-Allow-Origin': corsOrigin, Vary: 'Origin' } : {}),
      });

      let closed = false;
      request.raw.on('close', () => {
        closed = true;
      });

      const sink = (event: ChatEvent): void => {
        if (closed || res.writableEnded) return;
        res.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
      };

      try {
        await runChatTurn({
          ctx: employee,
          conversationId,
          sessionKey: key,
          message: parsed.data.message,
          sink,
        });
      } catch (err) {
        request.log.error({ err }, 'unhandled error in chat turn');
        sink({ type: 'error', message: 'Unexpected server error.' });
      } finally {
        if (!res.writableEnded) res.end();
      }
    },
  );
};
