import { describe, expect, it } from 'vitest';
import { SQL } from '../src/services/conversation-store.js';

/**
 * Structural guarantee that no conversation statement can ever read or write
 * across employees.
 *
 * These rows are payroll transcripts, and the conversation id reaching the
 * server is client-supplied. A single statement that forgot its employee scope
 * would be an IDOR, so the scope is asserted mechanically rather than left to
 * review.
 */

const TABLE = '"uat3"."tbl_rv_global"';
const statements = Object.entries(SQL).map(([name, build]) => [name, build(TABLE)] as const);

describe('every statement is employee-scoped', () => {
  it.each(statements)('%s references employee_id', (_name, sql) => {
    expect(sql).toMatch(/employee_id/);
  });

  // No exceptions: with no time-based retention sweep, EVERY statement is
  // scoped to one employee. Nothing here may touch another employee's rows.
  it.each(statements)('%s binds employee_id to the first parameter', (_name, sql) => {
    expect(sql).toMatch(/employee_id\s*=\s*\$1/);
  });

  it.each(statements)('%s targets only the configured table', (_name, sql) => {
    // `ON CONFLICT ... DO UPDATE` is a clause, not a table reference.
    const tables = sql.replace(/DO\s+UPDATE/gi, '').match(/(?:FROM|INTO|UPDATE)\s+(\S+)/gi) ?? [];
    expect(tables.length).toBeGreaterThan(0);
    for (const t of tables) expect(t).toContain(TABLE);
  });
});

describe('destructive statements', () => {
  const destructive = statements.filter(([, sql]) => /^\s*DELETE/.test(sql));

  // Pinned deliberately: a new DELETE appearing here should fail the build and
  // force someone to justify it, rather than sliding in unnoticed.
  it('there are exactly three (prune, remove, removeAll)', () => {
    expect(destructive.map(([name]) => name).sort()).toEqual(['prune', 'remove', 'removeAll']);
  });

  it.each(destructive)('%s has a WHERE clause', (_name, sql) => {
    expect(sql).toMatch(/WHERE/i);
  });
});

describe('list query', () => {
  it('never selects the turns document, so TOAST is not read to list threads', () => {
    expect(SQL.list(TABLE)).not.toMatch(/\bturns\b/);
  });

  it('orders by recency and is bounded', () => {
    const sql = SQL.list(TABLE);
    expect(sql).toMatch(/ORDER BY updated_at DESC/);
    expect(sql).toMatch(/LIMIT \$2/);
  });
});

describe('upsert', () => {
  it('appends rather than replacing the existing turns', () => {
    expect(SQL.upsert(TABLE)).toMatch(/turns\s*\|\|\s*EXCLUDED\.turns/);
  });

  it('reports whether a new thread was created, so prune runs once per thread', () => {
    expect(SQL.upsert(TABLE)).toMatch(/\(xmax = 0\) AS inserted/);
  });
});
