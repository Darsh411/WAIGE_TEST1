import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { dbEnabled, getPool, qualifiedTable } from '../db/pool.js';
import { buildTurns, deriveTitle } from './conversation-serialize.js';
import type {
  Artifact,
  ChatTurn,
  ConversationDetail,
  ConversationSummary,
  StoredTurn,
} from '../types/index.js';

/**
 * Durable conversation history — the SINGLE source of truth for transcripts.
 * There is no in-memory transcript cache, so what the model sees on a resumed
 * thread is exactly what is stored, and a client cannot supply its own history.
 *
 * Three rules shape everything here:
 *
 *  1. WRITES NEVER BLOCK THE CHAT RESPONSE. `persistTurn` is synchronous and
 *     returns void — it drops the turn on a queue drained on a later tick. It
 *     cannot be awaited even by accident.
 *  2. READS ARE DEADLINE-BOUNDED. A chat turn does read history, so every read
 *     is capped by CHAT_HISTORY_READ_DEADLINE_MS. A slow database costs the
 *     user that ceiling once, not an open-ended wait.
 *  3. EVERY FAILURE IS FAIL-OPEN. Each exported read returns a neutral value
 *     ([], null, false) rather than throwing, so a database outage degrades the
 *     assistant to a memoryless assistant instead of breaking it.
 *
 * Every statement filters on employee_id. The composite primary key is
 * (employee_id, conversation_id), so a mismatched employee matches zero rows
 * rather than relying on an authorization check somebody might forget.
 */

const log = logger.child({ component: 'conversation-store' });

/* ------------------------------------------------------------------ */
/* SQL                                                                 */
/* ------------------------------------------------------------------ */

/** Exported so a test can assert that no statement omits the employee scope. */
export const SQL = {
  upsert: (t: string): string => `
    INSERT INTO ${t} (employee_id, conversation_id, title, turns, turn_count)
    VALUES ($1, $2, $3, $4::jsonb, jsonb_array_length($4::jsonb))
    ON CONFLICT (employee_id, conversation_id) DO UPDATE
       SET turns      = ${t}.turns || EXCLUDED.turns,
           turn_count = ${t}.turn_count + jsonb_array_length(EXCLUDED.turns),
           title      = CASE WHEN ${t}.title = '' THEN EXCLUDED.title ELSE ${t}.title END,
           updated_at = now()
     WHERE ${t}.employee_id = $1
    RETURNING (xmax = 0) AS inserted, jsonb_array_length(turns) AS n_turns`,

  /**
   * Enforces the per-employee thread cap — the ONLY thing that deletes a
   * conversation the user did not delete themselves. Runs only when a NEW
   * thread was created, not on every turn.
   */
  prune: (t: string): string => `
    DELETE FROM ${t}
     WHERE employee_id = $1
       AND conversation_id IN (
           SELECT conversation_id FROM ${t}
            WHERE employee_id = $1
            ORDER BY updated_at DESC
            OFFSET $2)`,

  /** Never selects `turns`, so TOASTed docs are not detoasted to list threads. */
  list: (t: string): string => `
    SELECT conversation_id, title, turn_count, created_at, updated_at
      FROM ${t}
     WHERE employee_id = $1
     ORDER BY updated_at DESC
     LIMIT $2`,

  load: (t: string): string => `
    SELECT conversation_id, title, turn_count, turns, created_at, updated_at
      FROM ${t}
     WHERE employee_id = $1 AND conversation_id = $2`,

  exists: (t: string): string => `
    SELECT 1 FROM ${t} WHERE employee_id = $1 AND conversation_id = $2`,

  remove: (t: string): string => `
    DELETE FROM ${t} WHERE employee_id = $1 AND conversation_id = $2`,

  removeAll: (t: string): string => `
    DELETE FROM ${t} WHERE employee_id = $1`,
} as const;

/* ------------------------------------------------------------------ */
/* Circuit breaker                                                     */
/* ------------------------------------------------------------------ */

const BREAKER_THRESHOLD = 5;
const BREAKER_COOLDOWN_MS = 60_000;

let consecutiveFailures = 0;
let breakerOpenUntil = 0;

const breakerOpen = (): boolean => Date.now() < breakerOpenUntil;

const noteSuccess = (): void => {
  consecutiveFailures = 0;
};

const noteFailure = (err: unknown, op: string): void => {
  consecutiveFailures += 1;
  if (consecutiveFailures >= BREAKER_THRESHOLD && !breakerOpen()) {
    breakerOpenUntil = Date.now() + BREAKER_COOLDOWN_MS;
    queue.length = 0;
    log.error(
      { op, err: (err as Error)?.message, cooldownMs: BREAKER_COOLDOWN_MS },
      'conversation store circuit breaker opened — history is paused, chat is unaffected',
    );
  } else {
    log.warn({ op, err: (err as Error)?.message }, 'conversation store operation failed');
  }
};

const available = (): boolean => dbEnabled() && !breakerOpen();

/** Run a query, returning `fallback` on any failure. Never throws. */
const safeQuery = async <T>(
  op: string,
  fallback: T,
  run: (pool: NonNullable<ReturnType<typeof getPool>>) => Promise<T>,
): Promise<T> => {
  if (!available()) return fallback;
  const pool = getPool();
  if (!pool) return fallback;
  try {
    const result = await run(pool);
    noteSuccess();
    return result;
  } catch (err) {
    noteFailure(err, op);
    return fallback;
  }
};

/* ------------------------------------------------------------------ */
/* Write queue                                                         */
/* ------------------------------------------------------------------ */

export interface PersistTurnInput {
  employeeId: string;
  conversationId: string;
  userText: string;
  assistantText: string;
  artifacts: Artifact[];
}

const MAX_QUEUE = 500;
const queue: PersistTurnInput[] = [];
let draining = false;
let dropped = 0;

/**
 * Enqueue a completed exchange. Synchronous and void-returning BY DESIGN: the
 * caller sits on the chat response path and must not be able to await this.
 */
export const persistTurn = (input: PersistTurnInput): void => {
  if (!available()) return;
  if (queue.length >= MAX_QUEUE) {
    // Drop the OLDEST: the newest turn is the one the user is most likely to
    // come back to.
    queue.shift();
    dropped += 1;
    if (dropped % 50 === 1) log.warn({ dropped }, 'conversation write queue full, dropping oldest');
  }
  queue.push(input);
  if (!draining) {
    draining = true;
    setImmediate(() => {
      void drain();
    });
  }
};

const drain = async (): Promise<void> => {
  try {
    while (queue.length > 0) {
      if (!available()) {
        queue.length = 0;
        return;
      }
      const item = queue.shift();
      if (item) await writeTurn(item);
    }
  } finally {
    draining = false;
    // A turn enqueued while the last write was in flight would otherwise sit
    // in the queue until the next one arrived.
    if (queue.length > 0 && available()) {
      draining = true;
      setImmediate(() => {
        void drain();
      });
    }
  }
};

const writeTurn = async (input: PersistTurnInput): Promise<void> => {
  const table = qualifiedTable();
  const turns = buildTurns({
    userText: input.userText,
    assistantText: input.assistantText,
    artifacts: input.artifacts,
    persistArtifacts: env.CHAT_PERSIST_ARTIFACTS,
    at: new Date().toISOString(),
  });

  const result = await safeQuery('upsert', null, async (pool) =>
    pool.query<{ inserted: boolean }>(SQL.upsert(table), [
      input.employeeId,
      input.conversationId,
      deriveTitle(input.userText),
      JSON.stringify(turns),
    ]),
  );
  if (!result) return;

  // A thread is never trimmed — it keeps every turn. The only eviction in the
  // system is the thread cap below, and it costs a statement per NEW thread
  // rather than one per turn.
  if (result.rows[0]?.inserted) {
    await safeQuery('prune', null, (pool) =>
      pool.query(SQL.prune(table), [input.employeeId, env.CHAT_MAX_THREADS_PER_EMPLOYEE]),
    );
  }
};

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    timer.unref?.();
  });

/**
 * Bounded drain for shutdown. The deadline is enforced AROUND each write, not
 * just between them: a connection that hangs rather than failing would
 * otherwise hold SIGTERM open indefinitely.
 */
export const flushConversationQueue = async (timeoutMs = 2000): Promise<void> => {
  const deadline = Date.now() + timeoutMs;
  while (queue.length > 0 && available()) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) break;
    const item = queue.shift();
    if (!item) break;
    await Promise.race([writeTurn(item), sleep(remaining)]);
  }
  if (queue.length > 0) log.warn({ pending: queue.length }, 'shutdown flush left turns unwritten');
};

/* ------------------------------------------------------------------ */
/* Reads (awaited, always deadline-bounded)                            */
/* ------------------------------------------------------------------ */

/**
 * Cap on how long a caller waits for a read. Bounded HERE rather than in each
 * route, so no read can be added later that forgets its timeout.
 *
 * `statement_timeout` on the pool covers a slow *query*; this covers a slow or
 * exhausted *pool*, where the query has not started and the server-side timeout
 * therefore never fires.
 */
const bounded = async <T>(work: Promise<T>, fallback: T): Promise<T> => {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<T>((resolve) => {
    timer = setTimeout(() => resolve(fallback), env.CHAT_HISTORY_READ_DEADLINE_MS);
    timer.unref?.();
  });
  try {
    return await Promise.race([work, timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }
};

interface DbRow {
  conversation_id: string;
  title: string;
  turn_count: number;
  turns?: StoredTurn[];
  created_at: Date;
  updated_at: Date;
}

const toSummary = (row: DbRow): ConversationSummary => ({
  conversationId: row.conversation_id,
  title: row.title,
  turnCount: row.turn_count,
  createdAt: new Date(row.created_at).toISOString(),
  updatedAt: new Date(row.updated_at).toISOString(),
});

export const listConversations = async (employeeId: string): Promise<ConversationSummary[]> => {
  const result = await bounded(
    safeQuery('list', null, (pool) =>
      pool.query<DbRow>(SQL.list(qualifiedTable()), [
        employeeId,
        env.CHAT_MAX_THREADS_PER_EMPLOYEE,
      ]),
    ),
    null,
  );
  return result ? result.rows.map(toSummary) : [];
};

export const loadConversation = async (
  employeeId: string,
  conversationId: string,
): Promise<ConversationDetail | null> => {
  const result = await bounded(
    safeQuery('load', null, (pool) =>
      pool.query<DbRow>(SQL.load(qualifiedTable()), [employeeId, conversationId]),
    ),
    null,
  );
  const row = result?.rows[0];
  if (!row) return null;
  return { ...toSummary(row), turns: row.turns ?? [] };
};

/**
 * The transcript the model sees, oldest turn first. Read on every chat turn —
 * this is what replaced the in-memory transcript, so history can never be
 * client-supplied and a resumed thread is never silently truncated.
 *
 * Fail-open: no database, a timeout, or an open circuit all yield `[]`, which
 * makes the assistant memoryless for that turn rather than failing it.
 */
export const loadHistory = async (
  employeeId: string,
  conversationId: string,
): Promise<ChatTurn[]> => {
  const result = await bounded(
    safeQuery('history', null, (pool) =>
      pool.query<DbRow>(SQL.load(qualifiedTable()), [employeeId, conversationId]),
    ),
    null,
  );
  const turns = result?.rows[0]?.turns;
  if (!turns?.length) return [];
  // The WHOLE thread, untruncated.
  return turns
    // A turn stored with empty text would become an invalid Claude message.
    .filter((t) => t.text.trim().length > 0)
    .map((t) => ({ role: t.role, content: t.text }));
};

/** Ownership probe used by the chat route. Absent DB → false, never a throw. */
export const conversationExists = async (
  employeeId: string,
  conversationId: string,
): Promise<boolean> => {
  const result = await bounded(
    safeQuery('exists', null, (pool) =>
      pool.query(SQL.exists(qualifiedTable()), [employeeId, conversationId]),
    ),
    null,
  );
  return (result?.rowCount ?? 0) > 0;
};

export const deleteConversation = async (
  employeeId: string,
  conversationId: string,
): Promise<boolean> => {
  const result = await safeQuery('delete', null, (pool) =>
    pool.query(SQL.remove(qualifiedTable()), [employeeId, conversationId]),
  );
  return (result?.rowCount ?? 0) > 0;
};

export const deleteAllConversations = async (employeeId: string): Promise<boolean> => {
  const result = await safeQuery('delete-all', null, (pool) =>
    pool.query(SQL.removeAll(qualifiedTable()), [employeeId]),
  );
  return result !== null;
};

/** Test hook. */
export const resetStoreForTests = (): void => {
  queue.length = 0;
  draining = false;
  dropped = 0;
  consecutiveFailures = 0;
  breakerOpenUntil = 0;
};
