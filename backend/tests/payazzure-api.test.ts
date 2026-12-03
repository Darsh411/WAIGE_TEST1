import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as api from '../src/connectors/payazzure-api.js';
import type { EmployeeContext } from '../src/types/index.js';

/**
 * Contract tests for the endpoints wired into the assistant. These pin down the
 * exact query-parameter names the live FastAPI expects — several are
 * undocumented or inconsistently spelled, and a "tidy-up" rename silently turns
 * a working tool into a 422.
 */

const jsonResponse = (payload: unknown): Response =>
  ({ ok: true, status: 200, text: async () => JSON.stringify(payload) }) as Response;

let fetchMock: ReturnType<typeof vi.fn>;

/** A context that is already hydrated, so ensureContext short-circuits. */
const hydratedCtx = (): EmployeeContext => ({
  token: 'test-token',
  employeeId: 'EMP001',
  companyCode: 'ACME',
  branchId: '3',
  branchName: 'Hyderabad',
  financialYear: '2025-2026',
  employeeMainId: '42',
});

/** The URL of the Nth fetch call, parsed. */
const calledUrl = (index = 0): URL => new URL(fetchMock.mock.calls[index][0] as string);

const queryOf = (index = 0): Record<string, string> =>
  Object.fromEntries(calledUrl(index).searchParams.entries());

beforeEach(() => {
  fetchMock = vi.fn(async () => jsonResponse({ data: [] }));
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('monthBounds', () => {
  it('returns the first and last day of the month', () => {
    expect(api.monthBounds('2026-07')).toEqual({ start: '2026-07-01', end: '2026-07-31' });
    expect(api.monthBounds('2026-02')).toEqual({ start: '2026-02-01', end: '2026-02-28' });
  });

  it('handles leap years and zero-pads single-digit months', () => {
    expect(api.monthBounds('2024-02')).toEqual({ start: '2024-02-01', end: '2024-02-29' });
    expect(api.monthBounds('2026-01')).toEqual({ start: '2026-01-01', end: '2026-01-31' });
  });
});

describe('company/employee-scoped endpoints', () => {
  it.each([
    ['getProfile', '/api/v1/employees/profile'],
    ['getSalaryGrowth', '/api/v1/employees/growth'],
    ['getTasks', '/api/v1/employees/tasks'],
    ['getDashboardBanner', '/api/v1/employees/dashboard-banner'],
  ] as const)('%s hits %s with company code + EMPMAID', async (fn, path) => {
    await api[fn](hydratedCtx());
    expect(calledUrl().pathname).toBe(path);
    expect(queryOf()).toEqual({ char_companycode: 'ACME', num_employeemainid: '42' });
  });

  it('forwards the bearer token', async () => {
    await api.getProfile(hydratedCtx());
    const init = fetchMock.mock.calls[0][1] as RequestInit & { headers: Record<string, string> };
    expect(init.headers.authorization).toBe('Bearer test-token');
  });
});

describe('endpoints scoped from the JWT alone', () => {
  it.each([
    ['getTeamMembers', '/api/v1/employees/team-members'],
    ['getCompanyNews', '/api/v1/employees/news'],
    ['getNpsDeclaration', '/api/v1/employees/nps-declaration'],
    ['getVpfDeclaration', '/api/v1/employees/vpf-declaration'],
  ] as const)('%s sends no query params', async (fn, path) => {
    await api[fn](hydratedCtx());
    expect(calledUrl().pathname).toBe(path);
    expect(queryOf()).toEqual({});
  });
});

describe('getCoworkerEvents', () => {
  // Regression guard: `p_month_start_date` has an underscore after `p`,
  // `pmonth_end_date` does not. This asymmetry is what the API requires.
  it('sends the asymmetrically spelled month params verbatim', async () => {
    await api.getCoworkerEvents(hydratedCtx(), '2026-07-01', '2026-07-31');
    expect(calledUrl().pathname).toBe('/api/v1/employees/coworker-events');
    expect(queryOf()).toEqual({
      pbranchid: '3',
      p_month_start_date: '2026-07-01',
      pmonth_end_date: '2026-07-31',
    });
  });
});

describe('getHolidays', () => {
  it('sends the leave date range plus EMPMAID and branch id', async () => {
    await api.getHolidays(hydratedCtx(), '2026-01-01', '2026-01-31');
    expect(calledUrl().pathname).toBe('/api/v1/employees/off-days');
    expect(queryOf()).toEqual({
      leave_from_date: '2026-01-01',
      leave_to_date: '2026-01-31',
      num_employeemainid: '42',
      num_branchid: '3',
    });
  });
});

describe('getCalendarEvents', () => {
  it('sends only the date range', async () => {
    await api.getCalendarEvents(hydratedCtx(), '2026-07-01', '2026-07-31');
    expect(calledUrl().pathname).toBe('/api/v1/calendar/events');
    expect(queryOf()).toEqual({ from_date: '2026-07-01', to_date: '2026-07-31' });
  });
});

describe('response unwrapping', () => {
  it('unwraps a single profile object out of a { data: {...} } envelope', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ data: { empname: 'John', dob: '1990-01-01' } }));
    expect(await api.getProfile(hydratedCtx())).toEqual([{ empname: 'John', dob: '1990-01-01' }]);
  });

  it('unwraps a bare profile object', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ empname: 'John' }));
    expect(await api.getProfile(hydratedCtx())).toEqual([{ empname: 'John' }]);
  });

  it('still handles list responses in both envelope shapes', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ data: [{ year: 2025 }] }));
    expect(await api.getProfile(hydratedCtx())).toEqual([{ year: 2025 }]);

    fetchMock.mockResolvedValueOnce(jsonResponse([{ year: 2024 }]));
    expect(await api.getSalaryGrowth(hydratedCtx())).toEqual([{ year: 2024 }]);
  });

  it('returns no rows for an empty envelope', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ data: [] }));
    expect(await api.getProfile(hydratedCtx())).toEqual([]);
  });
});

describe('context hydration', () => {
  it('fetches global variables first when the context is cold', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        data: [
          {
            char_companycode: 'ACME',
            num_branchid: 3,
            char_branch: 'Hyderabad',
            reqyearyear_finanacialyearcode: '2025-2026',
            num_employeemainid: 42,
          },
        ],
      }),
    );

    const ctx: EmployeeContext = { token: 'test-token', employeeId: 'EMP001' };
    await api.getProfile(ctx);

    expect(calledUrl(0).pathname).toBe('/api/v1/employees/global-variables/EMP001');
    expect(queryOf(1)).toEqual({ char_companycode: 'ACME', num_employeemainid: '42' });
  });

  it('keeps a JWT-seeded EMPMAID when global variables omits it', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        data: [
          {
            char_companycode: 'ACME',
            num_branchid: 3,
            reqyearyear_finanacialyearcode: '2025-2026',
          },
        ],
      }),
    );

    const ctx: EmployeeContext = {
      token: 'test-token',
      employeeId: 'EMP001',
      employeeMainId: '99',
    };
    await api.getProfile(ctx);

    expect(queryOf(1).num_employeemainid).toBe('99');
  });
});
