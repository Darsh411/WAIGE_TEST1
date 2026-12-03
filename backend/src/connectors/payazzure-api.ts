import { env } from '../config/env.js';
import type { DataRow, EmployeeContext } from '../types/index.js';

/**
 * Typed client for the PayAzzure read-only data API (FastAPI).
 * See payazzure_fe/FastAPI_Reference-2.pdf. All employee endpoints require a
 * bearer JWT; the API enforces employee-scoped authorization server-side.
 */

export interface LoginBody {
  access_code: string;
  username: string;
  password: string;
}

export interface LoginResult {
  access_token: string;
  token_type: string;
}

/** Error carrying the upstream HTTP status so callers/tools can react (403, 429, ...). */
export class PayAzzureApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly detail?: string,
  ) {
    super(message);
    this.name = 'PayAzzureApiError';
  }
}

type Query = Record<string, string | number | undefined>;

const buildUrl = (path: string, query?: Query): string => {
  const url = new URL(path, env.DATA_API_BASE_URL);
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== null && `${v}` !== '') {
        url.searchParams.set(k, String(v));
      }
    }
  }
  return url.toString();
};

/** Normalizes both `{ data: [...] }` and bare-array responses to a row list. */
const extractRows = (payload: unknown): DataRow[] => {
  if (Array.isArray(payload)) return payload as DataRow[];
  if (payload && typeof payload === 'object') {
    const data = (payload as Record<string, unknown>).data;
    if (Array.isArray(data)) return data as DataRow[];
  }
  return [];
};

/**
 * Like `extractRows`, but also promotes a single object to a one-row list.
 * Needed for endpoints that answer with `{ data: { ... } }` or a bare object
 * (e.g. profile) rather than a list.
 */
const extractRowsLoose = (payload: unknown): DataRow[] => {
  const rows = extractRows(payload);
  if (rows.length) return rows;
  if (payload && typeof payload === 'object' && !Array.isArray(payload)) {
    const record = payload as Record<string, unknown>;
    if ('data' in record) {
      const inner = record.data;
      return inner && typeof inner === 'object' && !Array.isArray(inner) ? [inner as DataRow] : [];
    }
    return [record as DataRow];
  }
  return [];
};

/** "2026-07" -> { start: "2026-07-01", end: "2026-07-31" }. UTC arithmetic, so
 *  no timezone shift (a local Date + toISOString() loses a day in IST). */
export const monthBounds = (month: string): { start: string; end: string } => {
  const [year, monthNo] = month.split('-').map(Number);
  const pad = (n: number): string => String(n).padStart(2, '0');
  const lastDay = new Date(Date.UTC(year, monthNo, 0)).getUTCDate();
  return {
    start: `${year}-${pad(monthNo)}-01`,
    end: `${year}-${pad(monthNo)}-${pad(lastDay)}`,
  };
};

const readDetail = (payload: unknown): string | undefined => {
  if (payload && typeof payload === 'object') {
    const detail = (payload as Record<string, unknown>).detail;
    if (typeof detail === 'string') return detail;
    if (detail) return JSON.stringify(detail).slice(0, 300);
  }
  return undefined;
};

async function request(
  method: 'GET' | 'POST',
  path: string,
  opts: { token?: string; query?: Query; body?: unknown } = {},
): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), env.DATA_API_TIMEOUT_MS);

  const headers: Record<string, string> = {
    accept: 'application/json',
  };
  if (opts.token) headers.authorization = `Bearer ${opts.token}`;
  if (opts.body !== undefined) headers['content-type'] = 'application/json';

  let response: Response;
  try {
    response = await fetch(buildUrl(path, opts.query), {
      method,
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      signal: controller.signal,
    });
  } catch (err) {
    const aborted = (err as Error)?.name === 'AbortError';
    throw new PayAzzureApiError(
      aborted ? `Request to ${path} timed out` : `Network error calling ${path}`,
      aborted ? 408 : 502,
    );
  } finally {
    clearTimeout(timer);
  }

  const text = await response.text();
  let payload: unknown = undefined;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = text;
    }
  }

  if (!response.ok) {
    throw new PayAzzureApiError(
      `Data API ${method} ${path} failed (${response.status})`,
      response.status,
      readDetail(payload) ?? (typeof payload === 'string' ? payload.slice(0, 300) : undefined),
    );
  }

  return payload;
}

/* ------------------------------------------------------------------ */
/* Auth + context                                                      */
/* ------------------------------------------------------------------ */

export const login = async (body: LoginBody): Promise<LoginResult> => {
  const payload = (await request('POST', '/api/v1/auth/login', { body })) as LoginResult;
  return payload;
};

/**
 * Fetch employee context (branch id, company code, financial year, pay periods)
 * and cache it on the EmployeeContext. Idempotent: no-op once hydrated.
 */
export const ensureContext = async (ctx: EmployeeContext): Promise<EmployeeContext> => {
  if (ctx.companyCode && ctx.branchId && ctx.financialYear) return ctx;

  const rows = extractRows(
    await request('GET', `/api/v1/employees/global-variables/${encodeURIComponent(ctx.employeeId)}`, {
      token: ctx.token,
    }),
  );
  const g = (rows[0] ?? {}) as Record<string, unknown>;
  const str = (v: unknown): string | undefined => {
    const s = v === undefined || v === null ? '' : String(v).trim();
    return s ? s : undefined;
  };

  ctx.companyCode = str(g.char_companycode) ?? ctx.companyCode;
  ctx.branchId = str(g.num_branchid) ?? ctx.branchId;
  ctx.branchName = str(g.char_branch) ?? str(g.branchname) ?? ctx.branchName;
  ctx.financialYear = str(g.reqyearyear_finanacialyearcode) ?? ctx.financialYear;
  ctx.currentPayPeriod = str(g.reqmonthyear_spayperiod) ?? ctx.currentPayPeriod;
  ctx.previousPayPeriod = str(g.reqmonthyear_payperiod) ?? ctx.previousPayPeriod;
  ctx.employeeMainId = str(g.num_employeemainid) ?? str(g.empmaid) ?? ctx.employeeMainId;
  ctx.numCompanyId = str(g.num_companyid) ?? ctx.numCompanyId;
  return ctx;
};

/* ------------------------------------------------------------------ */
/* Data endpoints (semantic params in; infra params filled from ctx)   */
/* ------------------------------------------------------------------ */

export const getYtdReport = async (
  ctx: EmployeeContext,
  financialYear?: string,
): Promise<DataRow[]> => {
  await ensureContext(ctx);
  return extractRows(
    await request('GET', '/api/v1/employees/ytd-report', {
      token: ctx.token,
      query: {
        char_employeeid: ctx.employeeId,
        char_companycode: ctx.companyCode,
        reqyearyear_finanacialyearcode: financialYear ?? ctx.financialYear,
      },
    }),
  );
};

export const getItComputation = async (
  ctx: EmployeeContext,
  payPeriod: string,
  financialYear?: string,
): Promise<DataRow[]> => {
  await ensureContext(ctx);
  return extractRows(
    await request('GET', '/api/v1/payroll/it-computation', {
      token: ctx.token,
      query: {
        char_employeeid: ctx.employeeId,
        reqmonthyear_payperiod: payPeriod,
        reqyearyear_finanacialyearcode: financialYear ?? ctx.financialYear,
      },
    }),
  );
};

/**
 * Earnings and deductions for one pay period.
 *
 * The endpoint takes three parameters (it previously took six — branch and
 * financial year are gone) and returns structured rows rather than an HTML
 * document. Each row carries an earning in its `a*` fields and an unrelated
 * deduction in its `d*` fields at the same ordinal position; the two are
 * independent lists laid side by side, so a row is not one record.
 *
 * `payPeriod` is the long-form label the API expects, e.g. 'July 2025'.
 */
export const getPayslip = async (
  ctx: EmployeeContext,
  payPeriod: string,
): Promise<DataRow[]> => {
  await ensureContext(ctx);
  return extractRows(
    await request('GET', '/api/v1/employees/payslip', {
      token: ctx.token,
      query: {
        char_companycode: ctx.companyCode,
        char_employeeid: ctx.employeeId,
        reqmonthyear_payperiod: payPeriod,
      },
    }),
  );
};

export const getLeaveBalance = async (
  ctx: EmployeeContext,
  asOnDate: string,
): Promise<DataRow[]> =>
  extractRows(
    await request('GET', '/api/v1/employees/leave-balance', {
      token: ctx.token,
      query: { char_employeeid: ctx.employeeId, reqdate_asondate: asOnDate },
    }),
  );

export const getLeaveReport = async (ctx: EmployeeContext): Promise<DataRow[]> =>
  extractRows(
    await request('GET', `/api/v1/employees/leave-report/${encodeURIComponent(ctx.employeeId)}`, {
      token: ctx.token,
    }),
  );

export const getSubordinateLeaveReport = async (ctx: EmployeeContext): Promise<DataRow[]> =>
  extractRows(
    await request(
      'GET',
      `/api/v1/employees/subordinate-leave-report/${encodeURIComponent(ctx.employeeId)}`,
      { token: ctx.token },
    ),
  );

export const getAttendanceReport = async (
  ctx: EmployeeContext,
  year: number,
  month: number,
): Promise<DataRow[]> => {
  await ensureContext(ctx);
  return extractRows(
    await request('GET', '/api/v1/employees/attendance-report', {
      token: ctx.token,
      query: {
        num_branchid: ctx.branchId,
        char_companycode: ctx.companyCode,
        num_employeemainid: ctx.employeeMainId,
        reqyear_attendance_year: year,
        reqnum_attendance_month_number: month,
      },
    }),
  );
};

export const getExpenseClaims = async (ctx: EmployeeContext): Promise<DataRow[]> =>
  extractRows(
    await request(
      'GET',
      `/api/v1/employees/expense-claim-report/${encodeURIComponent(ctx.employeeId)}`,
      { token: ctx.token },
    ),
  );

export const getVehicleInfo = async (ctx: EmployeeContext): Promise<DataRow[]> =>
  extractRows(
    await request(
      'GET',
      `/api/v1/employees/vehicle-information-report/${encodeURIComponent(ctx.employeeId)}`,
      { token: ctx.token },
    ),
  );

/**
 * NPS (National Pension System) declarations. Takes no parameters — the JWT
 * identifies the employee, so there is nothing to pass or get wrong.
 * Rows: { payperiod, nps_amount, pran, ... }.
 */
export const getNpsDeclaration = async (ctx: EmployeeContext): Promise<DataRow[]> =>
  extractRows(
    await request('GET', '/api/v1/employees/nps-declaration', { token: ctx.token }),
  );

/**
 * VPF (Voluntary Provident Fund) declarations. Also JWT-identified, no params.
 * Rows: { payperiod, vpf_per, cal_amount, ... }.
 */
export const getVpfDeclaration = async (ctx: EmployeeContext): Promise<DataRow[]> =>
  extractRows(
    await request('GET', '/api/v1/employees/vpf-declaration', { token: ctx.token }),
  );

export const getCurrentShift = async (
  ctx: EmployeeContext,
  shiftDate: string,
): Promise<DataRow[]> => {
  // The endpoint requires num_employeemainid (as the frontend sends) — without
  // it the API errors instead of returning the shift. Hydrate context first.
  await ensureContext(ctx);
  return extractRows(
    await request('GET', '/api/v1/employees/current-shift', {
      token: ctx.token,
      query: {
        char_employeeid: ctx.employeeId,
        reqdate_shift_date: shiftDate,
        num_employeemainid: ctx.employeeMainId,
      },
    }),
  );
};

export const getReportingTo = async (ctx: EmployeeContext): Promise<DataRow[]> =>
  extractRows(
    await request('GET', `/api/v1/employees/reporting-to/${encodeURIComponent(ctx.employeeId)}`, {
      token: ctx.token,
    }),
  );

export const getSlabDetails = async (
  ctx: EmployeeContext,
  country: string,
  asOnDate: string,
  reportName: string,
): Promise<DataRow[]> =>
  extractRows(
    await request('GET', '/api/v1/employees/slab-details', {
      token: ctx.token,
      query: { char_country: country, date_asondate: asOnDate, char_reportname: reportName },
    }),
  );

export const getSalaryVariance = async (
  ctx: EmployeeContext,
  currentPeriod: string,
  previousPeriod: string,
): Promise<DataRow[]> => {
  await ensureContext(ctx);
  return extractRows(
    await request('GET', '/api/v1/employees/salary-variance', {
      token: ctx.token,
      query: {
        char_companycode: ctx.companyCode,
        reqmonthyear_spayperiod: currentPeriod,
        reqmonthyear_payperiod: previousPeriod,
        num_employeemainid: ctx.employeeMainId,
        num_branchid: ctx.branchId,
      },
    }),
  );
};

/**
 * Employee profile. Answers with a single record rather than a list, hence the
 * loose extractor.
 */
export const getProfile = async (ctx: EmployeeContext): Promise<DataRow[]> => {
  await ensureContext(ctx);
  return extractRowsLoose(
    await request('GET', '/api/v1/employees/profile', {
      token: ctx.token,
      query: { char_companycode: ctx.companyCode, num_employeemainid: ctx.employeeMainId },
    }),
  );
};

export const getSalaryGrowth = async (ctx: EmployeeContext): Promise<DataRow[]> => {
  await ensureContext(ctx);
  return extractRows(
    await request('GET', '/api/v1/employees/growth', {
      token: ctx.token,
      query: { char_companycode: ctx.companyCode, num_employeemainid: ctx.employeeMainId },
    }),
  );
};

export const getTasks = async (ctx: EmployeeContext): Promise<DataRow[]> => {
  await ensureContext(ctx);
  return extractRows(
    await request('GET', '/api/v1/employees/tasks', {
      token: ctx.token,
      query: { char_companycode: ctx.companyCode, num_employeemainid: ctx.employeeMainId },
    }),
  );
};

export const getDashboardBanner = async (ctx: EmployeeContext): Promise<DataRow[]> => {
  await ensureContext(ctx);
  return extractRows(
    await request('GET', '/api/v1/employees/dashboard-banner', {
      token: ctx.token,
      query: { char_companycode: ctx.companyCode, num_employeemainid: ctx.employeeMainId },
    }),
  );
};

/** The signed-in employee plus their direct reports. Scoped from the JWT alone. */
export const getTeamMembers = async (ctx: EmployeeContext): Promise<DataRow[]> =>
  extractRows(await request('GET', '/api/v1/employees/team-members', { token: ctx.token }));

/** Active ESS news items. Rate-limited upstream to 60 req/min. */
export const getCompanyNews = async (ctx: EmployeeContext): Promise<DataRow[]> =>
  extractRows(await request('GET', '/api/v1/employees/news', { token: ctx.token }));

export const getCoworkerEvents = async (
  ctx: EmployeeContext,
  startDate: string,
  endDate: string,
): Promise<DataRow[]> => {
  await ensureContext(ctx);
  return extractRows(
    await request('GET', '/api/v1/employees/coworker-events', {
      token: ctx.token,
      // The asymmetric spelling (`p_month_start_date` vs `pmonth_end_date`) is
      // exactly what the API requires — do not "tidy" it, or it answers 422.
      query: { pbranchid: ctx.branchId, p_month_start_date: startDate, pmonth_end_date: endDate },
    }),
  );
};

/** Company holidays / off-days falling inside a date range. */
export const getHolidays = async (
  ctx: EmployeeContext,
  fromDate: string,
  toDate: string,
): Promise<DataRow[]> => {
  await ensureContext(ctx);
  return extractRows(
    await request('GET', '/api/v1/employees/off-days', {
      token: ctx.token,
      query: {
        leave_from_date: fromDate,
        leave_to_date: toDate,
        num_employeemainid: ctx.employeeMainId,
        num_branchid: ctx.branchId,
      },
    }),
  );
};

/** Per-day roster events (Shift / Week Off / Shift Change) in a date range. */
export const getCalendarEvents = async (
  ctx: EmployeeContext,
  fromDate: string,
  toDate: string,
): Promise<DataRow[]> =>
  extractRows(
    await request('GET', '/api/v1/calendar/events', {
      token: ctx.token,
      query: { from_date: fromDate, to_date: toDate },
    }),
  );

/**
 * Home-page + UI preferences (font, colour, night mode, text size, chatbot
 * enablement, number/date formats, per-card visibility). JWT-identified.
 */
export const getHomePageConfig = async (ctx: EmployeeContext): Promise<DataRow[]> =>
  extractRows(
    await request('GET', '/api/v1/employees/home-page-config', { token: ctx.token }),
  );

/**
 * Menu list — screens/modules the authenticated user may reach, per
 * responsibility. JWT-identified.
 */
export const getMenuList = async (ctx: EmployeeContext): Promise<DataRow[]> =>
  extractRows(
    await request('GET', '/api/v1/employees/menu-list', { token: ctx.token }),
  );

/**
 * Resignation dashboard for the authenticated employee. JWT-identified.
 */
export const getResignation = async (ctx: EmployeeContext): Promise<DataRow[]> =>
  extractRows(
    await request('GET', '/api/v1/employees/resignation', { token: ctx.token }),
  );

/**
 * Master-change requests raised by the authenticated employee. JWT-identified.
 */
export const getRequestMasterChanges = async (ctx: EmployeeContext): Promise<DataRow[]> =>
  extractRows(
    await request('GET', '/api/v1/employees/request-master-changes', { token: ctx.token }),
  );

/**
 * Dashboard cards — which cards to render and in what order.
 */
export const getDisplayCards = async (ctx: EmployeeContext): Promise<DataRow[]> => {
  await ensureContext(ctx);
  return extractRows(
    await request('GET', '/api/v1/employees/display-cards', {
      token: ctx.token,
      query: { char_companycode: ctx.companyCode, num_branchid: ctx.branchId },
    }),
  );
};

/**
 * Payroll summary — one row per pay period for a financial year. Uses the
 * short parameter names (`num_empmaid`, `financialyear`, `compcode`) that the
 * endpoint expects; other endpoints use the fuller spellings.
 */
export const getPayrollSummary = async (
  ctx: EmployeeContext,
  financialYear?: string,
): Promise<DataRow[]> => {
  await ensureContext(ctx);
  return extractRows(
    await request('GET', '/api/v1/employees/payroll-summary', {
      token: ctx.token,
      query: {
        num_empmaid: ctx.employeeMainId,
        financialyear: financialYear ?? ctx.financialYear,
        compcode: ctx.companyCode,
      },
    }),
  );
};

/**
 * Tax & investment declarations grouped by section (80C, Other Income, …).
 * Takes both company identifiers — `char_companycode` and `num_companyid` —
 * plus the pay period and financial year.
 */
export const getDeclareTax = async (
  ctx: EmployeeContext,
  payPeriod: string,
  financialYear?: string,
): Promise<DataRow[]> => {
  await ensureContext(ctx);
  return extractRowsLoose(
    await request('GET', '/api/v1/employees/declare-tax', {
      token: ctx.token,
      query: {
        char_companycode: ctx.companyCode,
        num_companyid: ctx.numCompanyId,
        num_branchid: ctx.branchId,
        pfinancial_year: financialYear ?? ctx.financialYear,
        ppayperiod: payPeriod,
        num_employeemainid: ctx.employeeMainId,
      },
    }),
  );
};

/**
 * Payroll analytics — pay info + pay periods for the employee. Shape not
 * fully finalised upstream; caller sees whatever fields the API returns.
 */
export const getAnalyticsPayInfo = async (ctx: EmployeeContext): Promise<DataRow[]> => {
  await ensureContext(ctx);
  return extractRows(
    await request('GET', '/api/v1/payroll/analytics/pay-info-details', {
      token: ctx.token,
      query: {
        char_companycode: ctx.companyCode,
        num_employeemainid: ctx.employeeMainId,
      },
    }),
  );
};

/**
 * Current CTC as structured JSON. Note: takes `num_companyid` (numeric), not
 * the `char_companycode` string every other endpoint uses.
 */
export const getCurrentCtc = async (
  ctx: EmployeeContext,
  payPeriod: string,
  financialYear?: string,
): Promise<DataRow[]> => {
  await ensureContext(ctx);
  return extractRows(
    await request('GET', '/api/v1/payroll/current-ctc', {
      token: ctx.token,
      query: {
        num_companyid: ctx.numCompanyId,
        num_branchid: ctx.branchId,
        financial_year: financialYear ?? ctx.financialYear,
        reqmonthyear_payperiod: payPeriod,
        num_employeemainid: ctx.employeeMainId,
      },
    }),
  );
};

/**
 * Flexible benefit and CTC breakup. Takes both company identifiers.
 */
export const getFlexBreakup = async (
  ctx: EmployeeContext,
  payPeriod: string,
  financialYear?: string,
): Promise<DataRow[]> => {
  await ensureContext(ctx);
  return extractRows(
    await request('GET', '/api/v1/payroll/flex-breakup', {
      token: ctx.token,
      query: {
        char_companycode: ctx.companyCode,
        num_companyid: ctx.numCompanyId,
        num_branchid: ctx.branchId,
        financial_year: financialYear ?? ctx.financialYear,
        reqmonthyear_payperiod: payPeriod,
        num_employeemainid: ctx.employeeMainId,
      },
    }),
  );
};

/** Liveness of the upstream data API (used by /ready). */
export const dataApiHealthy = async (): Promise<boolean> => {
  try {
    await request('GET', '/health');
    return true;
  } catch {
    return false;
  }
};
