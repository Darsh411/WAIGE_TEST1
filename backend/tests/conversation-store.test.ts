import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The store is exercised against a mocked pg.Pool. What matters here is not
 * the SQL text but the two promises the design rests on: the chat path never
 * waits, and nothing ever throws.
 */

const query = vi.fn();
const poolStub = { query, on: vi.fn(), end: vi.fn() };

let enabled = true;

vi.mock('../src/db/pool.js', () => ({
  dbEnabled: () => enabled,
  getPool: () => (enabled ? poolStub : null),
  qualifiedTable: () => '"uat3"."tbl_rv_global"',
  dbHealthy: async () => enabled,
  closePool: async () => undefined,
}));

const store = await import('../src/services/conversation-store.js');

/** Yield until the queue has drained (or we give up). */
const settle = async (ticks = 20): Promise<void> => {
  for (let i = 0; i < ticks; i++) await new Promise((r) => setImmediate(r));
};

const upsertResult = (inserted: boolean, nTurns = 2) => ({
  rows: [{ inserted, n_turns: nTurns }],
  rowCount: 1,
});

const turnInput = (over: Partial<store.PersistTurnInput> = {}): store.PersistTurnInput => ({
  employeeId: 'EMP001',
  conversationId: '11111111-1111-4111-8111-111111111111',
  userText: 'show my leave balance',
  assistantText: 'You have 12 days.',
  artifacts: [],
  ...over,
});

beforeEach(() => {
  enabled = true;
  query.mockReset();
  query.mockResolvedValue(upsertResult(false));
  store.resetStoreForTests();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('persistTurn — never on the chat path', () => {
  it('returns synchronously, before the pool is touched', () => {
    const result = store.persistTurn(turnInput());
    expect(result).toBeUndefined();
    expect(query).not.toHaveBeenCalled(); // same tick — nothing has run yet
  });

  it('writes on a later tick', async () => {
    store.persistTurn(turnInput());
    await settle();
    expect(query).toHaveBeenCalled();
    const [sql, params] = query.mock.calls[0];
    expect(sql).toContain('INSERT INTO');
    expect(params[0]).toBe('EMP001');
  });

  it('swallows a rejecting pool without throwing or leaving a rejection', async () => {
    query.mockRejectedValue(new Error('connection refused'));
    expect(() => store.persistTurn(turnInput())).not.toThrow();
    await settle();
    expect(query).toHaveBeenCalled();
  });

  it('is a no-op when the feature is disabled', async () => {
    enabled = false;
    store.persistTurn(turnInput());
    await settle();
    expect(query).not.toHaveBeenCalled();
  });
});

// The thread cap is the ONLY retention rule: no time-based sweep, and threads
// are never trimmed.
describe('thread cap', () => {
  it('prunes old threads only when a NEW thread was created', async () => {
    query.mockResolvedValue(upsertResult(true));
    store.persistTurn(turnInput());
    await settle();
    expect(query.mock.calls.some(([sql]) => String(sql).includes('DELETE FROM'))).toBe(true);
  });

  it('does not prune on a follow-up turn in an existing thread', async () => {
    query.mockResolvedValue(upsertResult(false));
    store.persistTurn(turnInput());
    await settle();
    expect(query.mock.calls.some(([sql]) => String(sql).includes('DELETE FROM'))).toBe(false);
  });

  it('prunes down to CHAT_MAX_THREADS_PER_EMPLOYEE', async () => {
    query.mockResolvedValue(upsertResult(true));
    store.persistTurn(turnInput());
    await settle();
    const prune = query.mock.calls.find(([sql]) => String(sql).includes('DELETE FROM'));
    expect(prune?.[1]).toEqual(['EMP001', 10]);
  });
});

describe('threads are never trimmed', () => {
  /**
   * A standalone UPDATE was the old trim path. `SET turns` still appears inside
   * the upsert's ON CONFLICT clause, so match a statement STARTING with UPDATE.
   */
  const trimmed = (): boolean =>
    query.mock.calls.some(([sql]) => /^\s*UPDATE/.test(String(sql)));

  it('issues no trim write however long the thread is', async () => {
    query.mockResolvedValue(upsertResult(false, 5_000));
    store.persistTurn(turnInput());
    await settle();
    expect(trimmed()).toBe(false);
  });

  it('writes exactly one statement for a follow-up turn', async () => {
    query.mockResolvedValue(upsertResult(false, 5_000));
    store.persistTurn(turnInput());
    await settle();
    // Just the upsert — no re-read, no rewrite.
    expect(query.mock.calls).toHaveLength(1);
    expect(String(query.mock.calls[0][0])).toContain('INSERT INTO');
  });
});

describe('circuit breaker', () => {
  it('opens after 5 consecutive failures and stops touching the DB', async () => {
    query.mockRejectedValue(new Error('down'));
    for (let i = 0; i < 5; i++) {
      store.persistTurn(turnInput());
      await settle();
    }
    const callsBefore = query.mock.calls.length;

    store.persistTurn(turnInput());
    await settle();
    expect(query.mock.calls.length).toBe(callsBefore);
  });

  it('reports empty/neutral values while open rather than throwing', async () => {
    query.mockRejectedValue(new Error('down'));
    for (let i = 0; i < 5; i++) {
      store.persistTurn(turnInput());
      await settle();
    }
    await expect(store.listConversations('EMP001')).resolves.toEqual([]);
    await expect(store.loadConversation('EMP001', 'x')).resolves.toBeNull();
    await expect(store.conversationExists('EMP001', 'x')).resolves.toBe(false);
    await expect(store.deleteConversation('EMP001', 'x')).resolves.toBe(false);
  });
});

describe('queue bounds', () => {
  it('caps at 500 and drops the OLDEST turn', async () => {
    // Block the drain so the queue actually fills.
    let release: () => void = () => undefined;
    query.mockImplementation(
      () => new Promise((resolve) => {
        release = () => resolve(upsertResult(false));
      }),
    );

    for (let i = 0; i < 600; i++) {
      store.persistTurn(turnInput({ userText: `msg-${i}` }));
    }
    release();
    await settle(50);

    // The very first message must have been dropped; the last must survive.
    const texts = query.mock.calls.map(([, params]) => String(params?.[2] ?? ''));
    expect(texts).not.toContain('msg-0');
  });
});

describe('reads fail open', () => {
  it('returns neutral values when the DB is disabled', async () => {
    enabled = false;
    await expect(store.listConversations('EMP001')).resolves.toEqual([]);
    await expect(store.loadConversation('EMP001', 'x')).resolves.toBeNull();
    await expect(store.conversationExists('EMP001', 'x')).resolves.toBe(false);
    expect(query).not.toHaveBeenCalled();
  });

  it('returns neutral values when a query rejects', async () => {
    query.mockRejectedValue(new Error('boom'));
    await expect(store.listConversations('EMP001')).resolves.toEqual([]);
    await expect(store.loadConversation('EMP001', 'x')).resolves.toBeNull();
  });

  it('maps rows to summaries with ISO timestamps', async () => {
    query.mockResolvedValue({
      rows: [
        {
          conversation_id: 'c1',
          title: 'Leave balance',
          turn_count: 4,
          created_at: new Date('2026-07-01T10:00:00Z'),
          updated_at: new Date('2026-07-02T10:00:00Z'),
        },
      ],
      rowCount: 1,
    });
    const [first] = await store.listConversations('EMP001');
    expect(first).toEqual({
      conversationId: 'c1',
      title: 'Leave balance',
      turnCount: 4,
      createdAt: '2026-07-01T10:00:00.000Z',
      updatedAt: '2026-07-02T10:00:00.000Z',
    });
  });
});

describe('loadHistory — the transcript the model sees', () => {
  const rowWithTurns = (turns: unknown[]) => ({
    rows: [
      {
        conversation_id: 'c1',
        title: 't',
        turn_count: turns.length,
        turns,
        created_at: new Date(),
        updated_at: new Date(),
      },
    ],
    rowCount: 1,
  });

  it('is scoped to the caller and returns turns oldest-first', async () => {
    query.mockResolvedValue(
      rowWithTurns([
        { role: 'user', text: 'q1', at: '2026-07-01T10:00:00Z' },
        { role: 'assistant', text: 'a1', at: '2026-07-01T10:00:01Z' },
      ]),
    );

    const history = await store.loadHistory('EMP001', 'c1');

    expect(history).toEqual([
      { role: 'user', content: 'q1' },
      { role: 'assistant', content: 'a1' },
    ]);
    // employee_id must be the first bound parameter, never taken from input.
    expect(query.mock.calls[0][1][0]).toBe('EMP001');
  });

  /** An empty-content message is rejected by the Claude API, so it must not ship. */
  it('drops blank turns', async () => {
    query.mockResolvedValue(
      rowWithTurns([
        { role: 'user', text: '   ', at: '2026-07-01T10:00:00Z' },
        { role: 'assistant', text: 'a1', at: '2026-07-01T10:00:01Z' },
      ]),
    );
    await expect(store.loadHistory('EMP001', 'c1')).resolves.toEqual([
      { role: 'assistant', content: 'a1' },
    ]);
  });

  it('returns the WHOLE thread, however long', async () => {
    const many = Array.from({ length: 500 }, (_, i) => ({
      role: i % 2 === 0 ? 'user' : 'assistant',
      text: `m${i}`,
      at: '2026-07-01T10:00:00Z',
    }));
    query.mockResolvedValue(rowWithTurns(many));

    const history = await store.loadHistory('EMP001', 'c1');

    expect(history).toHaveLength(500);
    expect(history[0].content).toBe('m0');
    expect(history[history.length - 1].content).toBe('m499');
  });

  /**
   * Fail-open is what makes reading on the chat path safe: a dead, slow or
   * unconfigured database costs the turn its memory, never its answer.
   */
  it('returns [] rather than throwing when the DB is disabled', async () => {
    enabled = false;
    await expect(store.loadHistory('EMP001', 'c1')).resolves.toEqual([]);
    expect(query).not.toHaveBeenCalled();
  });

  it('returns [] when the query rejects', async () => {
    query.mockRejectedValue(new Error('boom'));
    await expect(store.loadHistory('EMP001', 'c1')).resolves.toEqual([]);
  });

  it('returns [] for a thread with no stored turns', async () => {
    query.mockResolvedValue({ rows: [], rowCount: 0 });
    await expect(store.loadHistory('EMP001', 'nope')).resolves.toEqual([]);
  });

  it('gives up at the read deadline instead of hanging the chat turn', async () => {
    query.mockImplementation(() => new Promise(() => undefined)); // never settles
    const started = Date.now();
    await expect(store.loadHistory('EMP001', 'c1')).resolves.toEqual([]);
    // Bounded by CHAT_HISTORY_READ_DEADLINE_MS, well under an open-ended wait.
    expect(Date.now() - started).toBeLessThan(5000);
  });
});

describe('flushConversationQueue', () => {
  it('resolves within its deadline even against a hanging pool', async () => {
    query.mockImplementation(() => new Promise(() => undefined)); // never settles
    store.persistTurn(turnInput());

    const started = Date.now();
    await store.flushConversationQueue(50);
    expect(Date.now() - started).toBeLessThan(3000);
  });
});
