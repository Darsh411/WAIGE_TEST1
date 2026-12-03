import { env } from '../config/env.js';
import type { DataRow, EmployeeContext } from '../types/index.js';

/**
 * In-memory, TTL-bounded per-conversation cache.
 *
 * Holds two things, neither of which is chat history — transcripts live only in
 * `conversation-store.ts`, so the database is their single source of truth:
 *  1. Cached employee context (branch id, company code, financial year, pay
 *     periods) so we hit the Global Variables endpoint at most once per TTL.
 *  2. A cache of tool-fetched rows keyed by a `sourceId`, so `render_chart` /
 *     `render_table` build artifacts from the REAL API data the model just saw
 *     — the model never hand-types numbers. This cannot move to the database:
 *     it is per-turn scratch data, read back within the same turn that wrote it.
 *
 * Entries are keyed by `sessionKey(employeeId, conversationId)` — NEVER by the
 * conversation id alone. The conversation id is client-supplied, so a bare key
 * would let one employee address another's entry and read their cached context
 * (including `isManager`) and raw tool rows.
 */

/**
 * Composite key binding a conversation to its owner. `::` cannot appear in a
 * UUID, so the two parts can never be confused.
 */
export const sessionKey = (employeeId: string, conversationId: string): string =>
  `${employeeId}::${conversationId}`;

interface CachedContext {
  companyCode?: string;
  branchId?: string;
  branchName?: string;
  financialYear?: string;
  currentPayPeriod?: string;
  previousPayPeriod?: string;
  employeeMainId?: string;
  isManager?: boolean;
}

export interface CachedData {
  /** e.g. "ytd_report", "payslip" — the tool that produced it. */
  readonly source: string;
  /** Human label for the dataset, used in artifact fallbacks. */
  readonly label: string;
  readonly rows: DataRow[];
}

interface SessionEntry {
  context: CachedContext;
  data: Map<string, CachedData>;
  expiresAt: number;
}

const store = new Map<string, SessionEntry>();

const ttlMs = (): number => env.SESSION_TTL_SECONDS * 1000;

const fresh = (): SessionEntry => ({
  context: {},
  data: new Map(),
  expiresAt: Date.now() + ttlMs(),
});

/** @param key composite key from `sessionKey()` — never a bare conversation id. */
const getEntry = (key: string): SessionEntry => {
  const existing = store.get(key);
  if (existing && existing.expiresAt > Date.now()) {
    existing.expiresAt = Date.now() + ttlMs();
    return existing;
  }
  const entry = fresh();
  store.set(key, entry);
  return entry;
};

/** Copy any cached context fields onto a fresh per-request EmployeeContext. */
export const applyCachedContext = (key: string, ctx: EmployeeContext): void => {
  const { context } = getEntry(key);
  ctx.companyCode ??= context.companyCode;
  ctx.branchId ??= context.branchId;
  ctx.branchName ??= context.branchName;
  ctx.financialYear ??= context.financialYear;
  ctx.currentPayPeriod ??= context.currentPayPeriod;
  ctx.previousPayPeriod ??= context.previousPayPeriod;
  ctx.employeeMainId ??= context.employeeMainId;
  ctx.isManager ??= context.isManager;
};

/** Persist the (now hydrated) context fields for reuse on later turns. */
export const cacheContext = (key: string, ctx: EmployeeContext): void => {
  const entry = getEntry(key);
  entry.context = {
    companyCode: ctx.companyCode,
    branchId: ctx.branchId,
    branchName: ctx.branchName,
    financialYear: ctx.financialYear,
    currentPayPeriod: ctx.currentPayPeriod,
    previousPayPeriod: ctx.previousPayPeriod,
    employeeMainId: ctx.employeeMainId,
    isManager: ctx.isManager,
  };
};

/** True when this key has a live entry — used as a free ownership probe. */
export const hasSession = (key: string): boolean => {
  const entry = store.get(key);
  return Boolean(entry && entry.expiresAt > Date.now());
};

/** Cache a tool's rows under a stable sourceId; returns the sourceId. */
export const putData = (
  key: string,
  sourceId: string,
  data: CachedData,
): string => {
  getEntry(key).data.set(sourceId, data);
  return sourceId;
};

export const getData = (key: string, sourceId: string): CachedData | undefined =>
  getEntry(key).data.get(sourceId);

export const listDataSources = (key: string): string[] =>
  Array.from(getEntry(key).data.keys());

/** Testing / ops helper. */
export const clearSession = (key: string): void => {
  store.delete(key);
};

/** Periodically evict expired sessions so the Map doesn't grow unbounded. */
export const startSessionSweeper = (intervalMs = 60_000): NodeJS.Timeout => {
  const timer = setInterval(() => {
    const now = Date.now();
    for (const [id, entry] of store) {
      if (entry.expiresAt <= now) store.delete(id);
    }
  }, intervalMs);
  timer.unref?.();
  return timer;
};
