import { beforeEach, describe, expect, it } from 'vitest';
import {
  applyCachedContext,
  cacheContext,
  clearSession,
  getData,
  hasSession,
  putData,
  sessionKey,
} from '../src/services/session-memory.js';
import type { EmployeeContext } from '../src/types/index.js';

const CONV = '11111111-1111-4111-8111-111111111111';
const alice = sessionKey('EMP-ALICE', CONV);
const bob = sessionKey('EMP-BOB', CONV);

const ctx = (employeeId: string, over: Partial<EmployeeContext> = {}): EmployeeContext => ({
  token: 't',
  employeeId,
  ...over,
});

beforeEach(() => {
  clearSession(alice);
  clearSession(bob);
});

describe('session isolation', () => {
  /**
   * Regression: entries used to be keyed on the conversation id alone, which
   * is client-supplied. One employee could pass another's id and inherit their
   * cached context and raw tool rows.
   */
  it('gives two employees separate entries for the SAME conversation id', () => {
    cacheContext(alice, ctx('EMP-ALICE', { companyCode: 'ACME', branchId: '3' }));

    const intruder = ctx('EMP-BOB');
    applyCachedContext(bob, intruder);

    expect(intruder.companyCode).toBeUndefined();
    expect(intruder.branchId).toBeUndefined();
  });

  it('does not leak the manager flag across employees', () => {
    // Alice is a verified manager.
    cacheContext(alice, ctx('EMP-ALICE', { isManager: true }));

    const intruder = ctx('EMP-BOB');
    applyCachedContext(bob, intruder);

    // Inheriting this would walk Bob straight past the authorization gate.
    expect(intruder.isManager).toBeUndefined();
  });

  it('does not leak cached tool rows across employees', () => {
    putData(alice, 'payslip-abc123', {
      source: 'payslip',
      label: 'Payslip',
      rows: [{ net_pay: 107905 }],
    });

    expect(getData(bob, 'payslip-abc123')).toBeUndefined();
    expect(getData(alice, 'payslip-abc123')?.rows[0].net_pay).toBe(107905);
  });

  it('builds a key that cannot be confused between its parts', () => {
    expect(sessionKey('EMP-ALICE', CONV)).toBe(`EMP-ALICE::${CONV}`);
    expect(sessionKey('EMP-ALICE', CONV)).not.toBe(sessionKey('EMP-BOB', CONV));
  });
});

describe('this cache holds no transcript', () => {
  /**
   * Transcripts live only in the database, so there is nothing here to go stale,
   * be forged, or expire mid-conversation. Cross-employee isolation for the
   * transcript itself is asserted in conversation-sql.test.ts (every statement
   * is employee-scoped) and conversation-store.test.ts (loadHistory).
   */
  it('exposes no history reader or writer', async () => {
    const mod = await import('../src/services/session-memory.js');
    for (const name of ['getHistory', 'appendHistory', 'hydrateHistory']) {
      expect(mod).not.toHaveProperty(name);
    }
  });
});

describe('hasSession', () => {
  it('is false for an unknown key and true after use', () => {
    expect(hasSession(alice)).toBe(false);
    cacheContext(alice, ctx('EMP-ALICE', { companyCode: 'ACME' }));
    expect(hasSession(alice)).toBe(true);
  });
});
