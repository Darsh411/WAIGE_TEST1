import { describe, expect, it } from 'vitest';
import { buildTurns, deriveTitle } from '../src/services/conversation-serialize.js';
import type { Artifact, ChartSpec, TableSpec } from '../src/types/index.js';

/**
 * There are no size or length limits on stored history — the per-employee
 * thread cap is the only retention rule. These tests pin that nothing is
 * silently shortened, and that redaction (a privacy control, not a limit)
 * still applies.
 */

const table = (rows: number, columns = 3): TableSpec => ({
  type: 'table',
  title: 'YTD',
  columns: Array.from({ length: columns }, (_, i) => ({ key: `c${i}`, label: `Col ${i}` })),
  rows: Array.from({ length: rows }, (_, r) =>
    Object.fromEntries(Array.from({ length: columns }, (_, c) => [`c${c}`, r * 100 + c])),
  ),
});

const chart = (points: number): ChartSpec => ({
  type: 'chart',
  kind: 'line',
  title: 'Net salary',
  xKey: 'month',
  series: [{ key: 'amount', label: 'Amount' }],
  data: Array.from({ length: points }, (_, i) => ({ month: `M${i}`, amount: i * 1000 })),
});

const build = (over: Partial<Parameters<typeof buildTurns>[0]> = {}) =>
  buildTurns({
    userText: 'q',
    assistantText: 'a',
    artifacts: [],
    persistArtifacts: true,
    at: '2026-07-27T00:00:00.000Z',
    ...over,
  });

describe('nothing is truncated', () => {
  it('stores a very long question in full', () => {
    const long = 'x'.repeat(50_000);
    const [user] = build({ userText: long });
    expect(user.text).toBe(long);
    expect(user.text).not.toContain('…');
  });

  it('stores a very long answer in full', () => {
    const long = 'y'.repeat(200_000);
    const [, assistant] = build({ assistantText: long });
    expect(assistant.text).toBe(long);
  });
});

describe('artifacts are stored whole', () => {
  it('keeps every row and column of a large table', () => {
    const big = table(500, 40);
    const [, assistant] = build({ artifacts: [big] });
    const stored = assistant.artifacts?.[0] as TableSpec;
    expect(stored.rows).toHaveLength(500);
    expect(stored.columns).toHaveLength(40);
  });

  it('keeps every point of a long chart series', () => {
    const big = chart(600);
    const [, assistant] = build({ artifacts: [big] });
    const stored = assistant.artifacts?.[0] as ChartSpec;
    expect(stored.data).toHaveLength(600);
  });

  it('keeps all artifacts from one answer, not just the first few', () => {
    const many: Artifact[] = [table(2), chart(3), table(4), chart(5), table(6)];
    const [, assistant] = build({ artifacts: many });
    expect(assistant.artifacts).toHaveLength(5);
  });

  it('never substitutes an "omitted" placeholder', () => {
    const [, assistant] = build({ artifacts: [table(5_000, 50)] });
    for (const a of assistant.artifacts ?? []) expect(a.type).not.toBe('omitted');
  });

  it('omits artifacts entirely when persistArtifacts is off', () => {
    const [, assistant] = build({ artifacts: [table(3)], persistArtifacts: false });
    expect(assistant.artifacts).toBeUndefined();
  });
});

describe('redaction still applies', () => {
  it('masks identifiers a user typed into the chat box', () => {
    const [user] = build({ userText: 'my PAN is ABCDE1234F, check it' });
    expect(user.text).not.toContain('ABCDE1234F');
  });

  it('masks identifiers in the assistant answer', () => {
    const [, assistant] = build({ assistantText: 'IFSC HDFC0001234 confirmed' });
    expect(assistant.text).not.toContain('HDFC0001234');
  });
});

describe('deriveTitle', () => {
  it('collapses whitespace to one line', () => {
    expect(deriveTitle('  show   my\n\nleave balance ')).toBe('show my leave balance');
  });

  it('redacts before storing', () => {
    expect(deriveTitle('PAN ABCDE1234F')).not.toContain('ABCDE1234F');
  });

  /**
   * The one remaining cap, and it is a schema constraint rather than a policy:
   * `title` is varchar(120), so an over-long value would fail the INSERT.
   */
  it('fits the varchar(120) title column', () => {
    const title = deriveTitle('q'.repeat(5_000));
    expect(title.length).toBeLessThanOrEqual(120);
    expect(title.endsWith('…')).toBe(true);
  });

  it('leaves a short title untouched', () => {
    expect(deriveTitle('show my leave balance')).toBe('show my leave balance');
  });
});
