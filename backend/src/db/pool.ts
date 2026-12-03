import pg from 'pg';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';

/**
 * Lazily-created Postgres pool for conversation history.
 *
 * Deliberately lazy: `buildApp()` must not acquire a database dependency, so
 * nothing connects until the first query. Every timeout is set, because the
 * failure mode that actually hurts is a database that is SLOW rather than one
 * that is down — an unbounded query would hold a connection and, without the
 * queue in conversation-store, delay a user's chat turn.
 */

const log = logger.child({ component: 'db' });

/** True when history persistence is switched on AND fully configured. */
export const dbEnabled = (): boolean =>
  env.CHAT_HISTORY_ENABLED &&
  Boolean(env.DB_HOST && env.DB_NAME && env.DB_USER && env.DB_PASSWORD);

let pool: pg.Pool | null = null;

export const getPool = (): pg.Pool | null => {
  if (!dbEnabled()) return null;
  if (pool) return pool;

  pool = new pg.Pool({
    host: env.DB_HOST,
    port: env.DB_PORT,
    database: env.DB_NAME,
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    ssl: env.DB_SSL ? { rejectUnauthorized: false } : false,
    max: env.DB_POOL_MAX,
    min: 0,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: env.DB_CONNECT_TIMEOUT_MS,
    // Internal firewalls silently drop idle TCP connections; without keepalive
    // the first write after a quiet period fails with ECONNRESET.
    keepAlive: true,
    keepAliveInitialDelayMillis: 10_000,
    allowExitOnIdle: true,
    application_name: 'payazzure-assistant',
    // Server-side ceilings, so a runaway query cannot outlive its usefulness
    // even if the client-side timeout is somehow bypassed.
    options: `-c statement_timeout=${env.DB_STATEMENT_TIMEOUT_MS} -c idle_in_transaction_session_timeout=5000`,
  });

  // Without this handler an error on an IDLE client is an unhandled 'error'
  // event on an EventEmitter, which takes the whole process down.
  pool.on('error', (err) => {
    log.warn({ err: err.message }, 'idle postgres client error (pool will recover)');
  });

  log.info({ host: env.DB_HOST, database: env.DB_NAME, schema: env.DB_SCHEMA }, 'postgres pool created');
  return pool;
};

/** Fully-qualified, quoted table name built from config. */
export const qualifiedTable = (): string => `"${env.DB_SCHEMA}"."${env.DB_TABLE}"`;

/** Single round-trip health probe. Never throws. */
export const dbHealthy = async (): Promise<boolean> => {
  const p = getPool();
  if (!p) return false;
  try {
    await p.query('SELECT 1');
    return true;
  } catch {
    return false;
  }
};

export const closePool = async (): Promise<void> => {
  const p = pool;
  pool = null;
  if (!p) return;
  try {
    await p.end();
  } catch (err) {
    log.warn({ err: (err as Error).message }, 'error closing postgres pool');
  }
};

/** Test hook — drops the memoized pool so a new config takes effect. */
export const resetPoolForTests = (): void => {
  pool = null;
};
