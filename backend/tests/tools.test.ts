import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { executeTool, stepLabel, toolDefinitions, type ToolExec } from '../src/ai/tools.js';
import type { Artifact } from '../src/types/index.js';

const jsonResponse = (payload: unknown): Response =>
  ({ ok: true, status: 200, text: async () => JSON.stringify(payload) }) as Response;

let fetchMock: ReturnType<typeof vi.fn>;

const makeExec = (): ToolExec & { artifacts: Artifact[] } => {
  const cache = new Map<string, { source: string; label: string; rows: Record<string, unknown>[] }>();
  const artifacts: Artifact[] = [];
  return {
    ctx: {
      token: 'test-token',
      employeeId: 'EMP001',
      companyCode: 'ACME',
      branchId: '3',
      branchName: 'Hyderabad',
      financialYear: '2025-2026',
      employeeMainId: '42',
    },
    emitArtifact: (artifact) => artifacts.push(artifact),
    cache: (sourceId, data) => cache.set(sourceId, data),
    read: (sourceId) => cache.get(sourceId),
    artifacts,
  };
};

const queryOf = (index = 0): Record<string, string> =>
  Object.fromEntries(new URL(fetchMock.mock.calls[index][0] as string).searchParams.entries());

beforeEach(() => {
  fetchMock = vi.fn(async () => jsonResponse({ data: [] }));
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('toolDefinitions', () => {
  const names = toolDefinitions.map((t) => t.name);

  it('exposes every data endpoint the UI renders', () => {
    expect(names).toEqual(
      expect.arrayContaining([
        'get_profile',
        'get_salary_growth',
        'get_tasks',
        'get_team_members',
        'get_coworker_events',
        'get_holidays',
        'get_calendar_events',
        'get_company_news',
        'get_dashboard_banner',
        'get_nps_declaration',
        'get_vpf_declaration',
      ]),
    );
  });

  it('has no duplicate names and a step label for each', () => {
    expect(new Set(names).size).toBe(names.length);
    for (const name of names) {
      expect(stepLabel(name, {})).not.toBe('Working on it');
    }
  });
});

describe('NPS and VPF declarations', () => {
  const rowsFrom = (result: { content: string }) => JSON.parse(result.content).rows;

  it.each([
    ['get_nps_declaration', '/api/v1/employees/nps-declaration'],
    ['get_vpf_declaration', '/api/v1/employees/vpf-declaration'],
  ])('%s calls %s with no query params', async (tool, path) => {
    await executeTool(tool, {}, makeExec());
    expect(new URL(fetchMock.mock.calls[0][0] as string).pathname).toBe(path);
    expect(queryOf()).toEqual({});
  });

  it('returns NPS rows to the model', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ data: [{ payperiod: 'June 2026', nps_amount: 5000 }] }),
    );
    const result = await executeTool('get_nps_declaration', {}, makeExec());
    expect(rowsFrom(result)[0]).toMatchObject({ payperiod: 'June 2026', nps_amount: 5000 });
  });

  it('returns VPF percentage and calculated amount', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ data: [{ payperiod: 'June 2026', vpf_per: 10, cal_amount: 6000 }] }),
    );
    const result = await executeTool('get_vpf_declaration', {}, makeExec());
    expect(rowsFrom(result)[0]).toMatchObject({ vpf_per: 10, cal_amount: 6000 });
  });

  /**
   * PRAN is a retirement account number, in the same class as UAN and PF no.
   * It must never reach the model, even though the endpoint returns it.
   */
  it('redacts the PRAN before the model sees it', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ data: [{ payperiod: 'June 2026', nps_amount: 5000, pran: '110012345678' }] }),
    );
    const result = await executeTool('get_nps_declaration', {}, makeExec());

    expect(result.content).not.toContain('110012345678');
    expect(rowsFrom(result)[0].pran).toBe('[REDACTED]');
    // The useful figures still come through.
    expect(rowsFrom(result)[0].nps_amount).toBe(5000);
  });
});

describe('authorization gate', () => {
  /** Which endpoint each fetch call hit, in order. */
  const paths = (): string[] =>
    fetchMock.mock.calls.map((c) => new URL(c[0] as string).pathname);

  const withReports = (rows: unknown[]) =>
    fetchMock.mockResolvedValueOnce(jsonResponse({ data: rows }));

  it.each(['get_subordinate_leave_report', 'get_reporting_to', 'get_team_members'])(
    'refuses %s when nobody reports to the employee',
    async (tool) => {
      withReports([]); // reporting-to comes back empty -> not a manager
      const result = await executeTool(tool, {}, makeExec());

      expect(result.isError).toBe(true);
      expect(result.content).toContain('I can only access your own');
      // Only the hierarchy check ran; the protected endpoint was never called.
      expect(paths()).toEqual(['/api/v1/employees/reporting-to/EMP001']);
    },
  );

  it('does not disclose what another role could see', async () => {
    withReports([]);
    const result = await executeTool('get_subordinate_leave_report', {}, makeExec());

    expect(result.content).toBe(
      "I'm sorry, but I can only access your own leave data — I'm not able to view or share leave details of your colleagues or peers.",
    );
    expect(result.content).not.toMatch(/manager|subordinate|reportee|if you/i);
  });

  it('allows a real manager through', async () => {
    withReports([{ empid: 'EMP002', empname: 'Karthik' }]);
    withReports([{ leave_type: 'Earned Leave', empid: 'EMP002' }]);

    const result = await executeTool('get_subordinate_leave_report', {}, makeExec());

    expect(result.isError).toBeUndefined();
    expect(JSON.parse(result.content).count).toBe(1);
    expect(paths()).toEqual([
      '/api/v1/employees/reporting-to/EMP001',
      '/api/v1/employees/subordinate-leave-report/EMP001',
    ]);
  });

  it('ignores a claimed role — the flag is only ever set from the hierarchy', async () => {
    const exec = makeExec();
    // Simulates the model (or a user assertion) trying to assert the role.
    (exec.ctx as { isManager?: boolean }).isManager = undefined;
    withReports([]);

    const result = await executeTool('get_subordinate_leave_report', {}, exec);

    expect(result.isError).toBe(true);
    expect(exec.ctx.isManager).toBe(false);
  });

  it('checks the hierarchy once per request, not once per tool call', async () => {
    const exec = makeExec();
    withReports([{ empid: 'EMP002' }]);
    withReports([{ leave_type: 'Earned Leave' }]);
    withReports([{ leave_type: 'Sick Leave' }]);

    await executeTool('get_subordinate_leave_report', {}, exec);
    await executeTool('get_subordinate_leave_report', {}, exec);

    expect(paths().filter((p) => p.includes('reporting-to'))).toHaveLength(1);
  });

  it('reuses the hierarchy fetch for get_reporting_to instead of refetching', async () => {
    withReports([{ empid: 'EMP002', empname: 'Karthik' }]);

    const result = await executeTool('get_reporting_to', {}, makeExec());

    expect(result.isError).toBeUndefined();
    expect(paths()).toEqual(['/api/v1/employees/reporting-to/EMP001']);
  });

  it.each(['get_payslip', 'get_leave_balance', 'get_profile', 'get_company_news'])(
    'does not gate %s — own or company-wide data',
    async (tool) => {
      const args = tool === 'get_payslip' ? { payPeriod: 'May 2025' } : {};
      await executeTool(tool, args, makeExec());
      expect(paths().some((p) => p.includes('reporting-to'))).toBe(false);
    },
  );
});

describe('executeTool — new data tools', () => {
  it('defaults get_coworker_events to the current month', async () => {
    const now = new Date();
    const expectedStart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;

    await executeTool('get_coworker_events', {}, makeExec());
    expect(queryOf().p_month_start_date).toBe(expectedStart);
  });

  it('honours an explicit month on get_coworker_events', async () => {
    await executeTool('get_coworker_events', { month: '2026-02' }, makeExec());
    expect(queryOf()).toMatchObject({
      p_month_start_date: '2026-02-01',
      pmonth_end_date: '2026-02-28',
    });
  });

  it('rejects a malformed month', async () => {
    const result = await executeTool('get_coworker_events', { month: 'Feb 2026' }, makeExec());
    expect(result.isError).toBe(true);
    expect(result.content).toContain('YYYY-MM');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('requires both dates on get_holidays', async () => {
    const result = await executeTool('get_holidays', { fromDate: '2026-01-01' }, makeExec());
    expect(result.isError).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('caches rows under a sourceId so they can be charted', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ data: [{ year: 2024, amount: 500000 }, { year: 2025, amount: 620000 }] }),
    );
    const exec = makeExec();
    const result = await executeTool('get_salary_growth', {}, exec);
    const { sourceId, count } = JSON.parse(result.content);

    expect(count).toBe(2);
    expect(exec.read(sourceId)?.rows).toHaveLength(2);

    const chart = await executeTool(
      'render_chart',
      {
        sourceId,
        kind: 'line',
        title: 'Salary growth',
        mode: 'direct',
        xField: 'year',
        valueFields: [{ field: 'amount' }],
      },
      exec,
    );
    expect(chart.isError).toBeUndefined();
    expect(exec.artifacts).toHaveLength(1);
  });

  it('reports no data rather than erroring on an empty result', async () => {
    const result = await executeTool('get_company_news', {}, makeExec());
    expect(result.isError).toBeUndefined();
    expect(JSON.parse(result.content)).toMatchObject({ count: 0, note: 'No data found.' });
  });

  it('surfaces an upstream 403 as a friendly message', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 403,
      text: async () => JSON.stringify({ detail: 'Forbidden' }),
    } as Response);

    const result = await executeTool('get_tasks', {}, makeExec());
    expect(result.isError).toBe(true);
    expect(result.content).toContain('not available for you');
  });

  it('keeps date of birth visible in a profile result', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ data: { empname: 'John', dob: '1990-01-01', pan: 'ABCDE1234F' } }),
    );
    const result = await executeTool('get_profile', {}, makeExec());
    const { rows } = JSON.parse(result.content);

    expect(rows[0].dob).toBe('1990-01-01');
    expect(rows[0].pan).toBe('[REDACTED]');
  });

  /**
   * Regression for a live leak: the real profile endpoint names fields in Title
   * Case With Spaces, which the exact-key redaction list did not cover, so home
   * address, personal phone, personal email and passport details reached the
   * model in full. Asserts the masking AND that useful neighbours survive.
   */
  it('redacts address / phone / personal email / passport in a real-shaped profile', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        data: {
          'Employee ID': '10300',
          'First Name': 'John',
          Designation: 'Senior Engineer',
          Department: 'Engineering',
          'Official Email': 'john@company.com',
          'Date of Birth': '1990-01-01',
          'Permanent Address Line 1': '12 Some Street',
          'Present Address Line 2': 'Near Some Park',
          'Primary Contact Number': '9876543210',
          'Alternate Contact Number': '9000000000',
          'Personal Email': 'john@personal.com',
          'Passport Number': 'Z1234567',
          'UAN Number': '100200300400',
          'Reimbursement Account Number': '987654321',
          'ESI Applicable': 'Y',
          'Aadhaar-PAN Linked': 'Y',
          'Bank Name': 'HDFC',
        },
      }),
    );
    const result = await executeTool('get_profile', {}, makeExec());
    const row = JSON.parse(result.content).rows[0];

    for (const key of [
      'Permanent Address Line 1',
      'Present Address Line 2',
      'Primary Contact Number',
      'Alternate Contact Number',
      'Personal Email',
      'Passport Number',
      'UAN Number',
      'Reimbursement Account Number',
    ]) {
      expect(row[key]).toBe('[REDACTED]');
    }

    // The raw values must not survive anywhere in the payload sent to the model.
    for (const secret of ['12 Some Street', '9876543210', 'john@personal.com', 'Z1234567']) {
      expect(result.content).not.toContain(secret);
    }

    // Over-redaction guard: these answer real questions and must stay.
    expect(row.Designation).toBe('Senior Engineer');
    expect(row.Department).toBe('Engineering');
    expect(row['Official Email']).toBe('john@company.com');
    expect(row['Date of Birth']).toBe('1990-01-01');
    expect(row['ESI Applicable']).toBe('Y');
    expect(row['Aadhaar-PAN Linked']).toBe('Y');
    expect(row['Bank Name']).toBe('HDFC');
    expect(row['Employee ID']).toBe('10300');
  });
});
