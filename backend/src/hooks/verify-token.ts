import { createHash } from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { logger } from '../config/logger.js';
import * as api from '../connectors/payazzure-api.js';

/**
 * Proves a bearer token is genuine before we serve anything on our OWN
 * authority.
 *
 * `requireAuth` only DECODES the JWT — it never checks the signature, on the
 * grounds that the data API verifies it. That reasoning holds for the chat
 * route, where every byte returned is fetched upstream with the caller's token,
 * so a forged token simply gets a 401 from FastAPI.
 *
 * It does NOT hold for the conversation-history routes: those read from our own
 * database keyed on the employee id in the token. Without this check anyone
 * could base64url `{"char_employeeid":"<victim>"}`, append a junk signature and
 * read another employee's payroll transcripts — and scoping every query by
 * employee_id would not help, because employee_id is the forged value.
 *
 * The proof is a single cheap authenticated upstream call: the data API rejects
 * a bad signature, so a success means the token is real AND belongs to the
 * employee it claims. Cached briefly by token hash to keep the thread list snappy.
 *
 * This is the interim measure. The real fix is verifying the signature locally
 * once the data-API team provides the JWKS endpoint or shared secret.
 */

const log = logger.child({ component: 'verify-token' });

const TTL_MS = 60_000;
const MAX_ENTRIES = 1_000;

interface CacheEntry {
  valid: boolean;
  expiresAt: number;
}

const cache = new Map<string, CacheEntry>();

/** Never key the cache on the raw token — it would sit in a heap dump. */
const fingerprint = (token: string): string =>
  createHash('sha256').update(token).digest('base64url').slice(0, 32);

const remember = (key: string, valid: boolean): void => {
  if (cache.size >= MAX_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  cache.set(key, { valid, expiresAt: Date.now() + TTL_MS });
};

/**
 * Fastify preHandler. Must run AFTER `requireAuth`, which populates
 * `request.employee`.
 */
export const requireVerifiedToken = async (
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> => {
  const employee = request.employee;
  if (!employee) {
    await reply.code(401).send({ error: 'Unauthenticated' });
    return;
  }

  const key = fingerprint(employee.token);
  const hit = cache.get(key);
  if (hit && hit.expiresAt > Date.now()) {
    if (!hit.valid) await reply.code(401).send({ error: 'Invalid or expired token' });
    return;
  }

  try {
    // Any employee-scoped upstream call works; this one is already used to
    // hydrate context, so it is warm and cheap.
    await api.ensureContext({ token: employee.token, employeeId: employee.employeeId });
    remember(key, true);
  } catch (err) {
    const status = (err as { status?: number }).status;
    if (status === 401 || status === 403) {
      remember(key, false);
      log.warn({ employeeId: employee.employeeId, status }, 'rejected unverifiable token');
      await reply.code(401).send({ error: 'Invalid or expired token' });
      return;
    }
    // Upstream is down rather than rejecting us. Fail CLOSED: we cannot prove
    // the token is genuine, and this route serves data on our own authority.
    log.warn({ err: (err as Error).message }, 'could not verify token upstream');
    await reply.code(503).send({ error: 'Unable to verify your session right now' });
  }
};

/** Test hook. */
export const resetTokenCacheForTests = (): void => cache.clear();
