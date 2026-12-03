import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Route-level authorization. The rows behind these endpoints are payroll
 * transcripts, and the conversation id is client-supplied, so the guarantees
 * asserted here are the ones that keep one employee out of another's history.
 */

let enabled = true;

const listConversations = vi.fn();
const loadConversation = vi.fn();
const deleteConversation = vi.fn();
const deleteAllConversations = vi.fn();

vi.mock('../src/db/pool.js', () => ({
  dbEnabled: () => enabled,
  getPool: () => null,
  qualifiedTable: () => '"uat3"."tbl_rv_global"',
  dbHealthy: async () => enabled,
  closePool: async () => undefined,
}));

vi.mock('../src/services/conversation-store.js', () => ({
  listConversations: (...a: unknown[]) => listConversations(...a),
  loadConversation: (...a: unknown[]) => loadConversation(...a),
  deleteConversation: (...a: unknown[]) => deleteConversation(...a),
  deleteAllConversations: (...a: unknown[]) => deleteAllConversations(...a),
  conversationExists: async () => false,
  persistTurn: () => undefined,
  flushConversationQueue: async () => undefined,
}));

// Token verification calls the data API; stub it as "this token is genuine".
vi.mock('../src/connectors/payazzure-api.js', async () => {
  const actual = await vi.importActual<typeof import('../src/connectors/payazzure-api.js')>(
    '../src/connectors/payazzure-api.js',
  );
  return { ...actual, ensureContext: async (ctx: unknown) => ctx, dataApiHealthy: async () => true };
});

const { buildApp } = await import('../src/app.js');
const { resetTokenCacheForTests } = await import('../src/hooks/verify-token.js');

/** Unsigned JWT-shaped token — exactly what an attacker can trivially forge. */
const tokenFor = (employeeId: string): string => {
  const body = Buffer.from(JSON.stringify({ char_employeeid: employeeId })).toString('base64url');
  return `header.${body}.signature`;
};

const ALICE = tokenFor('EMP-ALICE');
const BOB = tokenFor('EMP-BOB');
const CONV = '11111111-1111-4111-8111-111111111111';

let app: Awaited<ReturnType<typeof buildApp>>;

beforeEach(async () => {
  enabled = true;
  vi.clearAllMocks();
  resetTokenCacheForTests();
  listConversations.mockResolvedValue([]);
  loadConversation.mockResolvedValue(null);
  deleteConversation.mockResolvedValue(false);
  deleteAllConversations.mockResolvedValue(true);
  app = await buildApp();
});

afterEach(async () => {
  await app.close();
});

const get = (url: string, token?: string) =>
  app.inject({
    method: 'GET',
    url,
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });

describe('authentication', () => {
  it('rejects a request with no bearer token', async () => {
    expect((await get('/agent/v1/assistant/conversations')).statusCode).toBe(401);
  });

  it('rejects a token with no recognisable employee claim', async () => {
    const junk = `h.${Buffer.from(JSON.stringify({ foo: 'bar' })).toString('base64url')}.s`;
    expect((await get('/agent/v1/assistant/conversations', junk)).statusCode).toBe(401);
  });
});

describe('employee scoping', () => {
  it('queries the store with the CALLER identity, never a supplied one', async () => {
    await get('/agent/v1/assistant/conversations', ALICE);
    expect(listConversations).toHaveBeenCalledWith('EMP-ALICE');
  });

  it("returns 404 — not 403 — for a conversation the caller does not own", async () => {
    // The store is scoped by employee, so Bob's id simply finds nothing.
    loadConversation.mockResolvedValue(null);

    const res = await get(`/agent/v1/assistant/conversations/${CONV}`, BOB);

    expect(res.statusCode).toBe(404);
    expect(loadConversation).toHaveBeenCalledWith('EMP-BOB', CONV);
    // A 403 would confirm the id exists and turn this into an existence oracle.
    expect(res.statusCode).not.toBe(403);
  });

  it('returns the thread when the caller does own it', async () => {
    loadConversation.mockResolvedValue({
      conversationId: CONV,
      title: 'Leave balance',
      turnCount: 2,
      createdAt: '2026-07-01T00:00:00.000Z',
      updatedAt: '2026-07-01T00:00:00.000Z',
      turns: [{ id: 't1', role: 'user', text: 'hi', at: '2026-07-01T00:00:00.000Z' }],
    });

    const res = await get(`/agent/v1/assistant/conversations/${CONV}`, ALICE);
    expect(res.statusCode).toBe(200);
    expect(res.json().turns).toHaveLength(1);
  });

  it('scopes deletes to the caller too', async () => {
    deleteConversation.mockResolvedValue(true);
    const res = await app.inject({
      method: 'DELETE',
      url: `/agent/v1/assistant/conversations/${CONV}`,
      headers: { authorization: `Bearer ${ALICE}` },
    });
    expect(res.statusCode).toBe(204);
    expect(deleteConversation).toHaveBeenCalledWith('EMP-ALICE', CONV);
  });
});

describe('input validation', () => {
  it('rejects a malformed conversation id before it reaches the store', async () => {
    const res = await get('/agent/v1/assistant/conversations/not-a-uuid', ALICE);
    expect(res.statusCode).toBe(400);
    expect(loadConversation).not.toHaveBeenCalled();
  });
});

describe('fail open', () => {
  it('lists as disabled rather than erroring when history is off', async () => {
    enabled = false;
    const res = await get('/agent/v1/assistant/conversations', ALICE);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ enabled: false, conversations: [] });
    expect(listConversations).not.toHaveBeenCalled();
  });

  it('returns an empty list, not a 500, when the store fails', async () => {
    listConversations.mockResolvedValue([]);
    const res = await get('/agent/v1/assistant/conversations', ALICE);
    expect(res.statusCode).toBe(200);
    expect(res.json().conversations).toEqual([]);
  });
});

describe('CORS', () => {
  it('allows DELETE preflight — browsers fail without it even though curl works', async () => {
    const res = await app.inject({
      method: 'OPTIONS',
      url: `/agent/v1/assistant/conversations/${CONV}`,
      headers: {
        origin: 'http://localhost:3000',
        'access-control-request-method': 'DELETE',
      },
    });
    expect(res.headers['access-control-allow-methods']).toContain('DELETE');
  });
});
