import { randomUUID } from 'node:crypto';
import type Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import * as api from '../connectors/payazzure-api.js';
import { PayAzzureApiError } from '../connectors/payazzure-api.js';
import { redactData } from '../services/guardrails.js';
import {
  buildChartDirect,
  buildChartPivot,
  buildTable,
  buildTablePivot,
} from '../services/artifacts.js';
import { findHtmlDocument, htmlToTableSpec } from '../services/html-table.js';
import type { CachedData } from '../services/session-memory.js';
import type { Artifact, DataRow, EmployeeContext } from '../types/index.js';

/** Per-request context handed to every tool execution. */
export interface ToolExec {
  ctx: EmployeeContext;
  emitArtifact: (artifact: Artifact) => void;
  cache: (sourceId: string, data: CachedData) => void;
  read: (sourceId: string) => CachedData | undefined;
}

export interface ToolResult {
  content: string;
  isError?: boolean;
}

const MAX_ROWS_TO_MODEL = 60;
const MAX_STR = 1600;

const stripHtml = (s: string): string =>
  s
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim();

/** Redact PII, flatten HTML blobs to text, and cap size before the model sees it. */
const prepareForModel = (rows: DataRow[]): DataRow[] =>
  redactData(rows.slice(0, MAX_ROWS_TO_MODEL)).map((row) => {
    const out: DataRow = {};
    for (const [k, v] of Object.entries(row)) {
      if (typeof v === 'string') {
        const text = /<[a-z!/]/i.test(v) ? stripHtml(v) : v;
        out[k] = text.length > MAX_STR ? `${text.slice(0, MAX_STR)}…` : text;
      } else {
        out[k] = v;
      }
    }
    return out;
  });

const newSourceId = (source: string): string => `${source}-${randomUUID().slice(0, 8)}`;

/** Cache raw rows for artifacts, return a compact model-facing tool result. */
const dataResult = (
  exec: ToolExec,
  source: string,
  label: string,
  rows: DataRow[],
): ToolResult => {
  if (rows.length === 0) {
    return { content: JSON.stringify({ source, count: 0, rows: [], note: 'No data found.' }) };
  }
  const sourceId = newSourceId(source);
  exec.cache(sourceId, { source, label, rows });
  return {
    content: JSON.stringify({
      sourceId,
      source,
      count: rows.length,
      rows: prepareForModel(rows),
    }),
  };
};

const errorResult = (err: unknown): ToolResult => {
  if (err instanceof PayAzzureApiError) {
    const friendly =
      err.status === 403
        ? 'That data is not available for you (access denied by the payroll system).'
        : err.status === 404
          ? 'No matching record was found.'
          : err.status === 429
            ? 'The payroll system is rate-limiting requests right now — please try again shortly.'
            : err.status === 408
              ? 'The payroll system took too long to respond.'
              : `The payroll system returned an error (${err.status}).`;
    return { content: friendly, isError: true };
  }
  return { content: 'Something went wrong fetching that data.', isError: true };
};

/* ------------------------------------------------------------------ */
/* Role verification                                                   */
/* ------------------------------------------------------------------ */

/**
 * What a tool exposes, and therefore what must be true before it may run:
 *
 *  - `self`    — only the signed-in employee's own record. Always allowed; the
 *                data API additionally scopes every response by the JWT.
 *  - `company` — information published to everyone (news, banners, statutory
 *                slabs, the shared celebrations feed the dashboard shows all
 *                staff). Always allowed.
 *  - `manager` — another employee's record. Allowed only when the payroll
 *                system confirms someone reports to this employee.
 *
 * Every tool is classified explicitly. `self` is the default for anything not
 * listed, so a new tool is closed by default until someone classifies it.
 */
type AccessLevel = 'self' | 'company' | 'manager';

const TOOL_ACCESS: Readonly<Record<string, AccessLevel>> = {
  get_subordinate_leave_report: 'manager',
  get_reporting_to: 'manager',
  get_team_members: 'manager',
  get_coworker_events: 'company',
  get_company_news: 'company',
  get_dashboard_banner: 'company',
  get_slab_details: 'company',
  // Branch/company-level UI configuration rather than employee-scoped payroll
  // data — display-cards is keyed only on company code + branch id. Classified
  // explicitly so the table documents intent; both already passed the gate,
  // since only 'manager' is enforced.
  get_display_cards: 'company',
  get_menu_list: 'company',
};

/**
 * Wording used when a tool declines on authorization grounds. The system prompt
 * requires these be relayed verbatim with nothing added — in particular no hint
 * about what some other role could see, which both leaks information and invites
 * the user to claim that role.
 */
const REFUSALS: Readonly<Record<string, string>> = {
  get_subordinate_leave_report:
    "I'm sorry, but I can only access your own leave data — I'm not able to view or share leave details of your colleagues or peers.",
};

const DEFAULT_REFUSAL =
  "I'm sorry, but I can only access your own HR and payroll details — I'm not able to view or share other employees' records.";

/** Direct reports, fetched at most once per request. */
const directReportsCache = new WeakMap<EmployeeContext, DataRow[]>();

const getDirectReports = async (ctx: EmployeeContext): Promise<DataRow[]> => {
  const cached = directReportsCache.get(ctx);
  if (cached) return cached;
  const rows = await api.getReportingTo(ctx);
  directReportsCache.set(ctx, rows);
  ctx.isManager = rows.length > 0;
  return rows;
};

/**
 * Resolve manager status from the reporting hierarchy: an employee is a manager
 * only if the payroll system says someone reports to them.
 *
 * Deliberately NOT derived from anything the user asserts. "Yes I'm a manager"
 * reaches the model as ordinary conversation text and carries no weight here —
 * this check runs in code the model cannot be talked around.
 */
const resolveIsManager = async (ctx: EmployeeContext): Promise<boolean> => {
  if (ctx.isManager === undefined) await getDirectReports(ctx);
  return ctx.isManager === true;
};

/**
 * Mandatory gate in front of every tool. Returns a refusal to hand back to the
 * model, or null when the call may proceed.
 */
const authorize = async (name: string, ctx: EmployeeContext): Promise<ToolResult | null> => {
  if ((TOOL_ACCESS[name] ?? 'self') !== 'manager') return null;
  if (await resolveIsManager(ctx)) return null;
  return { content: REFUSALS[name] ?? DEFAULT_REFUSAL, isError: true };
};

/** Today in the server's local timezone. Deliberately not `toISOString()`,
 *  which returns yesterday for a UTC+ server (e.g. IST) before the offset. */
const today = (): string => {
  const d = new Date();
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/* ------------------------------------------------------------------ */
/* Input schemas (zod for runtime validation)                          */
/* ------------------------------------------------------------------ */

const S = {
  ytd: z.object({ financialYear: z.string().optional() }),
  payslip: z.object({ payPeriod: z.string().min(1) }),
  itc: z.object({ payPeriod: z.string().min(1), financialYear: z.string().optional() }),
  leaveBalance: z.object({ asOnDate: z.string().optional() }),
  attendance: z.object({
    year: z.number().int().min(1900).max(2100),
    month: z.number().int().min(1).max(12),
  }),
  currentShift: z.object({ shiftDate: z.string().min(1) }),
  slab: z.object({
    country: z.string().min(1),
    asOnDate: z.string().min(1),
    reportName: z.string().min(1),
  }),
  variance: z.object({
    currentPeriod: z.string().min(1),
    previousPeriod: z.string().min(1),
  }),
  coworkerEvents: z.object({
    month: z.string().regex(/^\d{4}-\d{2}$/, 'month must be "YYYY-MM"').optional(),
  }),
  dateRange: z.object({
    fromDate: z.string().min(1),
    toDate: z.string().min(1),
  }),
  empty: z.object({}).passthrough(),
  // Optional financial year — everything defaults to the current FY from context.
  fyOptional: z.object({ financialYear: z.string().optional() }),
  // Optional pay period + FY — used by declare-tax / current-ctc / flex-breakup.
  periodOptional: z.object({
    payPeriod: z.string().min(1).optional(),
    financialYear: z.string().optional(),
  }),
  chart: z.object({
    sourceId: z.string().min(1),
    kind: z.enum(['bar', 'line', 'pie', 'area']),
    title: z.string().min(1),
    mode: z.enum(['direct', 'pivot']),
    xField: z.string().optional(),
    valueFields: z
      .array(z.object({ field: z.string(), label: z.string().optional(), stackId: z.string().optional() }))
      .optional(),
    categoryField: z.string().optional(),
    seriesField: z.string().optional(),
    valueField: z.string().optional(),
    seriesInclude: z.array(z.string()).optional(),
    note: z.string().optional(),
  }),
  table: z.object({
    sourceId: z.string().min(1),
    title: z.string().min(1),
    mode: z.enum(['direct', 'pivot']).optional(),
    columns: z
      .array(
        z.object({
          field: z.string(),
          label: z.string().optional(),
          align: z.enum(['left', 'right', 'center']).optional(),
        }),
      )
      .optional(),
    rowField: z.string().optional(),
    columnField: z.string().optional(),
    valueField: z.string().optional(),
    rowLabel: z.string().optional(),
    limit: z.number().int().positive().optional(),
  }),
};

/* ------------------------------------------------------------------ */
/* Tool definitions (advertised to Claude)                             */
/* ------------------------------------------------------------------ */

const obj = (
  properties: Record<string, unknown>,
  required: string[] = [],
): Anthropic.Tool['input_schema'] => ({
  type: 'object',
  properties,
  ...(required.length ? { required } : {}),
});

const str = (description: string) => ({ type: 'string', description });
const num = (description: string) => ({ type: 'number', description });

export const toolDefinitions: Anthropic.Tool[] = [
  {
    name: 'get_employee_context',
    description:
      "Returns the signed-in employee's payroll context: company code, branch, financial year, and current/previous pay periods. Call this if you need sensible defaults for a month or financial year.",
    input_schema: obj({}),
  },
  {
    name: 'get_ytd_report',
    description:
      'Fetch the year-to-date payroll report (all pay heads by month) for a financial year. Returns long-format rows of { item, month, amount }.',
    input_schema: obj({ financialYear: str('e.g. "2025-2026" (defaults to current FY)') }),
  },
  {
    name: 'get_payslip',
    description:
      "Fetch the employee's payslip for a given month — the earnings and deductions detail. Returns rows in which the a* fields are an EARNING (apaycode, aamount, ytdaamount) and the d* fields are a SEPARATE, UNRELATED deduction (dpaycode, damount, ytddaamount) that merely shares the row. Read the two sides as two independent lists; a row's earning and deduction are not a pair. Either side may be blank once the shorter list runs out. Gross, total deductions and net pay are NOT in the response — sum the sides to get them.",
    input_schema: obj({ payPeriod: str('e.g. "May 2025"') }, ['payPeriod']),
  },
  {
    name: 'get_it_computation',
    description: 'Fetch the income-tax computation for a given pay month.',
    input_schema: obj(
      { payPeriod: str('e.g. "January 2026"'), financialYear: str('e.g. "2025-2026"') },
      ['payPeriod'],
    ),
  },
  {
    name: 'get_leave_balance',
    description: "Fetch the employee's leave balance as of a date.",
    input_schema: obj({ asOnDate: str('YYYY-MM-DD; defaults to today') }),
  },
  {
    name: 'get_leave_report',
    description: 'Fetch the leave applications the employee has submitted.',
    input_schema: obj({}),
  },
  {
    name: 'get_subordinate_leave_report',
    description:
      "Fetch leave applications submitted by the employee's subordinates (managers only).",
    input_schema: obj({}),
  },
  {
    name: 'get_attendance_report',
    description: 'Fetch the attendance calendar for a given month/year.',
    input_schema: obj({ year: num('e.g. 2026'), month: num('month number 1-12') }, ['year', 'month']),
  },
  {
    name: 'get_expense_claims',
    description: 'Fetch the employee’s expense claims.',
    input_schema: obj({}),
  },
  {
    name: 'get_vehicle_info',
    description: 'Fetch vehicle entitlement information for the employee.',
    input_schema: obj({}),
  },
  {
    name: 'get_nps_declaration',
    description:
      'Fetch the employee’s NPS (National Pension System) declarations — one row per pay period of { payperiod, nps_amount }. Use this for questions about NPS contributions, how much is being put into NPS, or NPS declarations across the year.',
    input_schema: obj({}),
  },
  {
    name: 'get_vpf_declaration',
    description:
      'Fetch the employee’s VPF (Voluntary Provident Fund) declarations — one row per pay period of { payperiod, vpf_per (the declared percentage), cal_amount (the calculated contribution) }. Use this for questions about VPF contributions, the VPF percentage declared, or VPF across the year.',
    input_schema: obj({}),
  },
  {
    name: 'get_current_shift',
    description: 'Fetch the shift assigned to the employee for a specific date.',
    input_schema: obj({ shiftDate: str('YYYY-MM-DD') }, ['shiftDate']),
  },
  {
    name: 'get_reporting_to',
    description: 'Fetch the employees who report to the signed-in employee.',
    input_schema: obj({}),
  },
  {
    name: 'get_slab_details',
    description: 'Fetch configured policy slab details (e.g. income tax) for a country as of a date.',
    input_schema: obj(
      {
        country: str('e.g. "IND"'),
        asOnDate: str('YYYY-MM-DD'),
        reportName: str('e.g. "IncomeTax"'),
      },
      ['country', 'asOnDate', 'reportName'],
    ),
  },
  {
    name: 'get_salary_variance',
    description:
      'Fetch the pay-code-level salary variance between two pay periods (current vs previous).',
    input_schema: obj(
      {
        currentPeriod: str('current month, e.g. "February 2026"'),
        previousPeriod: str('previous month, e.g. "January 2026"'),
      },
      ['currentPeriod', 'previousPeriod'],
    ),
  },
  {
    name: 'get_profile',
    description:
      "Fetch the signed-in employee's profile details: name, employee id, official email, date of birth, date of joining, department, designation, grade, cost centre, location and branch. Use this for any question about who the employee is or their employment details.",
    input_schema: obj({}),
  },
  {
    name: 'get_salary_growth',
    description:
      'Fetch the salary growth history — one row per year of { year, amount, paycode, designation }. Each row also carries the designation (the role held that year). Use this for questions about pay progression, hikes, or how salary changed over the years. When you visualize this, ALSO render a table (render_table, direct mode) with columns Year, Role (the designation) and Gross Salary — not just the salary chart — so the role held each year is shown, exactly as the app does. Include the Role column only when designation is present; if it is missing, omit that column.',
    input_schema: obj({}),
  },
  {
    name: 'get_tasks',
    description:
      'Fetch the workflow tasks / to-do items assigned to the employee. Returns rows of { task_name, task_desc, duedate, status, priority }.',
    input_schema: obj({}),
  },
  {
    name: 'get_team_members',
    description:
      'Fetch the employee plus the usernames of their direct reports. Returns rows of { username }. For fuller reportee records use get_reporting_to instead.',
    input_schema: obj({}),
  },
  {
    name: 'get_coworker_events',
    description:
      "Fetch coworkers' birthdays and work anniversaries falling in a month. Returns rows of { empname, event_type, event_date, years }.",
    input_schema: obj({ month: str('"YYYY-MM"; defaults to the current month') }),
  },
  {
    name: 'get_holidays',
    description:
      'Fetch company holidays and off-days falling inside a date range. Returns rows of { holiday_date, holiday_desc, holiday_type }. Use this when the user asks about holidays or is planning leave.',
    input_schema: obj(
      { fromDate: str('YYYY-MM-DD'), toDate: str('YYYY-MM-DD') },
      ['fromDate', 'toDate'],
    ),
  },
  {
    name: 'get_calendar_events',
    description:
      'Fetch the employee’s day-by-day roster for a date range. Returns rows of { startdate, eventtype, title }, where eventtype is typically "Shift", "Week Off" or "Shift Change". Use this for "what\'s on my calendar" / week-off questions; use get_current_shift for a single specific day.',
    input_schema: obj(
      { fromDate: str('YYYY-MM-DD'), toDate: str('YYYY-MM-DD') },
      ['fromDate', 'toDate'],
    ),
  },
  {
    name: 'get_company_news',
    description:
      'Fetch active company/ESS news items. Returns rows of { title, subtitle, modifiedon, link }.',
    input_schema: obj({}),
  },
  {
    name: 'get_dashboard_banner',
    description:
      'Fetch active announcement banners shown on the employee dashboard. Returns rows of { title, subtitle, banner_type, link }.',
    input_schema: obj({}),
  },
  {
    name: 'get_payroll_summary',
    description:
      'Fetch the payroll summary for a financial year — one row per pay period with fields like { firstname, empid, finyrcode, gross, anetpay, totded, ... }. This is the yearly counterpart to get_payslip (which returns the earnings and deductions detail for a single period). Use it for questions about pay history, net vs gross across the year, or total deductions per month.',
    input_schema: obj({ financialYear: str('e.g. "2025-2026" (defaults to current FY)') }),
  },
  {
    name: 'get_current_ctc',
    description:
      "Fetch the employee's current CTC (Cost to Company) as structured JSON for a pay period. Use this for questions about total compensation, CTC breakup, or annual package value.",
    input_schema: obj({
      payPeriod: str('e.g. "January 2026" (defaults to current pay period)'),
      financialYear: str('e.g. "2025-2026" (defaults to current FY)'),
    }),
  },
  {
    name: 'get_flex_breakup',
    description:
      'Fetch the flexible benefit and CTC breakup for a pay period. Use this for questions about flexi benefits, chosen benefit allocations, or the detailed CTC composition.',
    input_schema: obj({
      payPeriod: str('e.g. "January 2026" (defaults to current pay period)'),
      financialYear: str('e.g. "2025-2026" (defaults to current FY)'),
    }),
  },
  {
    name: 'get_analytics_pay_info',
    description:
      "Fetch payroll analytics — pay info and pay periods for the employee. Use this for questions about pay trends or when a broad snapshot of the employee's pay history is needed.",
    input_schema: obj({}),
  },
  {
    name: 'get_declare_tax',
    description:
      'Fetch tax & investment declarations grouped by section (80C, Other Income, HRA, etc.) for a pay period. Use this for questions about the employee\'s declared investments, chapter VI-A deductions, tax regime, or gross income declared.',
    input_schema: obj({
      payPeriod: str('e.g. "January 2026" (defaults to current pay period)'),
      financialYear: str('e.g. "2025-2026" (defaults to current FY)'),
    }),
  },
  {
    name: 'get_resignation',
    description:
      "Fetch the employee's resignation dashboard — status, dates, and any raised resignation request details. Use this for questions about resignation status, last working day, or notice period.",
    input_schema: obj({}),
  },
  {
    name: 'get_master_change_requests',
    description:
      'Fetch master-change requests raised by the employee (e.g. change of address, bank details, dependants). Use this for questions about pending or historical profile-change requests.',
    input_schema: obj({}),
  },
  {
    name: 'get_menu_list',
    description:
      'Fetch the list of screens/modules the signed-in employee can reach, based on their assigned responsibilities. Use this for questions like "what can I do here" or "which modules do I have access to".',
    input_schema: obj({}),
  },
  {
    name: 'get_home_page_config',
    description:
      "Fetch the employee's home page configuration — per-card visibility plus UI preferences (font, colour, night mode, text size, chatbot enablement, number and date formats). Use this for questions about the employee's own display preferences.",
    input_schema: obj({}),
  },
  {
    name: 'get_display_cards',
    description:
      'Fetch which dashboard cards to render and in what order for the employee. Use this for questions about the layout or contents of the dashboard.',
    input_schema: obj({}),
  },
  {
    name: 'render_chart',
    description:
      'Render a chart from data already fetched by a data tool. Reference that tool result via its sourceId. Use mode "pivot" for long-format data (e.g. YTD: categoryField="month", seriesField="item", valueField="amount", seriesInclude=["NET SALARY"]); use mode "direct" for wide data (xField + valueFields).',
    input_schema: obj(
      {
        sourceId: str('sourceId from a prior data tool result'),
        kind: { type: 'string', enum: ['bar', 'line', 'pie', 'area'] },
        title: str('chart title'),
        mode: { type: 'string', enum: ['direct', 'pivot'] },
        xField: str('(direct) category/x field'),
        valueFields: {
          type: 'array',
          description: '(direct) numeric fields to plot',
          items: obj({ field: str('row field'), label: str('legend label'), stackId: str('stack group') }, ['field']),
        },
        categoryField: str('(pivot) field for x-axis category, e.g. "month"'),
        seriesField: str('(pivot) field whose values become series, e.g. "item"'),
        valueField: str('(pivot) numeric value field, e.g. "amount"'),
        seriesInclude: { type: 'array', description: '(pivot) restrict to these series values', items: { type: 'string' } },
        note: str('optional note under the chart'),
      },
      ['sourceId', 'kind', 'title', 'mode'],
    ),
  },
  {
    name: 'render_table',
    description:
      'Render a table from data already fetched by a data tool (reference it via sourceId). Use mode "pivot" for long-format data such as YTD (one row per item per month) so each item becomes a single row with one column per month: set rowField="item", columnField="month", valueField="amount". Use mode "direct" (the default) for data that is already one row per entity.',
    input_schema: obj(
      {
        sourceId: str('sourceId from a prior data tool result'),
        title: str('table title'),
        mode: { type: 'string', enum: ['direct', 'pivot'], description: 'default "direct"' },
        columns: {
          type: 'array',
          description: '(direct) columns to include (defaults to all)',
          items: obj(
            { field: str('row field'), label: str('column header'), align: { type: 'string', enum: ['left', 'right', 'center'] } },
            ['field'],
          ),
        },
        rowField: str('(pivot) field whose values become rows, e.g. "item"'),
        columnField: str('(pivot) field whose values become columns, e.g. "month"'),
        valueField: str('(pivot) numeric value field, e.g. "amount"'),
        rowLabel: str('(pivot) header label for the row column, e.g. "Pay Head"'),
        limit: num('max rows (default 50)'),
      },
      ['sourceId', 'title'],
    ),
  },
];

/* ------------------------------------------------------------------ */
/* Step labels (SSE "thinking" text)                                   */
/* ------------------------------------------------------------------ */

export const stepLabel = (name: string, input: Record<string, unknown>): string => {
  const p = (k: string): string => (input?.[k] != null ? String(input[k]) : '');
  switch (name) {
    case 'get_employee_context': return 'Loading your payroll profile';
    case 'get_ytd_report': return `Fetching your YTD report${p('financialYear') ? ` for FY ${p('financialYear')}` : ''}`;
    case 'get_payslip': return `Fetching your payslip${p('payPeriod') ? ` for ${p('payPeriod')}` : ''}`;
    case 'get_it_computation': return `Fetching your tax computation${p('payPeriod') ? ` for ${p('payPeriod')}` : ''}`;
    case 'get_leave_balance': return 'Checking your leave balance';
    case 'get_leave_report': return 'Fetching your leave history';
    case 'get_subordinate_leave_report': return "Fetching your team's leave";
    case 'get_attendance_report': return `Summarizing attendance${p('month') ? ` for ${p('month')}/${p('year')}` : ''}`;
    case 'get_expense_claims': return 'Fetching your expense claims';
    case 'get_vehicle_info': return 'Fetching your vehicle details';
    case 'get_nps_declaration': return 'Fetching your NPS declarations';
    case 'get_vpf_declaration': return 'Fetching your VPF declarations';
    case 'get_current_shift': return `Checking your shift${p('shiftDate') ? ` on ${p('shiftDate')}` : ''}`;
    case 'get_reporting_to': return 'Fetching your reportees';
    case 'get_slab_details': return 'Fetching policy slab details';
    case 'get_salary_variance': return `Comparing ${p('previousPeriod')} vs ${p('currentPeriod')}`;
    case 'get_profile': return 'Loading your profile';
    case 'get_salary_growth': return 'Fetching your salary growth';
    case 'get_tasks': return 'Fetching your tasks';
    case 'get_team_members': return 'Fetching your team';
    case 'get_coworker_events': return `Checking celebrations${p('month') ? ` in ${p('month')}` : ' this month'}`;
    case 'get_holidays': return 'Looking up holidays';
    case 'get_calendar_events': return 'Checking your calendar';
    case 'get_company_news': return 'Fetching company news';
    case 'get_dashboard_banner': return 'Fetching announcements';
    case 'get_payroll_summary': return `Fetching your payroll summary${p('financialYear') ? ` for FY ${p('financialYear')}` : ''}`;
    case 'get_current_ctc': return `Fetching your CTC${p('payPeriod') ? ` for ${p('payPeriod')}` : ''}`;
    case 'get_flex_breakup': return `Fetching your flex breakup${p('payPeriod') ? ` for ${p('payPeriod')}` : ''}`;
    case 'get_analytics_pay_info': return 'Fetching pay analytics';
    case 'get_declare_tax': return `Fetching your tax declarations${p('payPeriod') ? ` for ${p('payPeriod')}` : ''}`;
    case 'get_resignation': return 'Fetching your resignation status';
    case 'get_master_change_requests': return 'Fetching your master-change requests';
    case 'get_menu_list': return 'Loading your accessible menu';
    case 'get_home_page_config': return 'Loading your home page preferences';
    case 'get_display_cards': return 'Loading your dashboard cards';
    case 'render_chart': return `Building chart: ${p('title')}`;
    case 'render_table': return `Building table: ${p('title')}`;
    default: return 'Working on it';
  }
};

/* ------------------------------------------------------------------ */
/* Execution                                                           */
/* ------------------------------------------------------------------ */

export const executeTool = async (
  name: string,
  rawInput: unknown,
  exec: ToolExec,
): Promise<ToolResult> => {
  const input = (rawInput ?? {}) as Record<string, unknown>;
  try {
    // Authorization runs before any dispatch, for every tool without exception.
    const refusal = await authorize(name, exec.ctx);
    if (refusal) return refusal;

    switch (name) {
      case 'get_employee_context': {
        await api.ensureContext(exec.ctx);
        return {
          content: JSON.stringify({
            companyCode: exec.ctx.companyCode,
            branch: exec.ctx.branchName,
            financialYear: exec.ctx.financialYear,
            currentPayPeriod: exec.ctx.currentPayPeriod,
            previousPayPeriod: exec.ctx.previousPayPeriod,
          }),
        };
      }
      case 'get_ytd_report': {
        const a = S.ytd.parse(input);
        return dataResult(exec, 'ytd_report', 'YTD report', await api.getYtdReport(exec.ctx, a.financialYear));
      }
      case 'get_payslip': {
        const a = S.payslip.parse(input);
        return dataResult(exec, 'payslip', `Payslip ${a.payPeriod}`, await api.getPayslip(exec.ctx, a.payPeriod));
      }
      case 'get_it_computation': {
        const a = S.itc.parse(input);
        return dataResult(exec, 'it_computation', `Tax computation ${a.payPeriod}`, await api.getItComputation(exec.ctx, a.payPeriod, a.financialYear));
      }
      case 'get_leave_balance': {
        const a = S.leaveBalance.parse(input);
        return dataResult(exec, 'leave_balance', 'Leave balance', await api.getLeaveBalance(exec.ctx, a.asOnDate ?? today()));
      }
      case 'get_leave_report':
        return dataResult(exec, 'leave_report', 'Leave history', await api.getLeaveReport(exec.ctx));
      case 'get_subordinate_leave_report':
        return dataResult(exec, 'subordinate_leave', 'Subordinate leave', await api.getSubordinateLeaveReport(exec.ctx));
      case 'get_attendance_report': {
        const a = S.attendance.parse(input);
        return dataResult(exec, 'attendance', 'Attendance', await api.getAttendanceReport(exec.ctx, a.year, a.month));
      }
      case 'get_expense_claims':
        return dataResult(exec, 'expense_claims', 'Expense claims', await api.getExpenseClaims(exec.ctx));
      case 'get_vehicle_info':
        return dataResult(exec, 'vehicle_info', 'Vehicle info', await api.getVehicleInfo(exec.ctx));
      case 'get_nps_declaration':
        return dataResult(exec, 'nps_declaration', 'NPS declarations', await api.getNpsDeclaration(exec.ctx));
      case 'get_vpf_declaration':
        return dataResult(exec, 'vpf_declaration', 'VPF declarations', await api.getVpfDeclaration(exec.ctx));
      case 'get_current_shift': {
        const a = S.currentShift.parse(input);
        return dataResult(exec, 'current_shift', 'Current shift', await api.getCurrentShift(exec.ctx, a.shiftDate));
      }
      case 'get_reporting_to':
        // Already fetched by the authorization gate — reuse, don't refetch.
        return dataResult(exec, 'reporting_to', 'Reportees', await getDirectReports(exec.ctx));
      case 'get_slab_details': {
        const a = S.slab.parse(input);
        return dataResult(exec, 'slab_details', 'Slab details', await api.getSlabDetails(exec.ctx, a.country, a.asOnDate, a.reportName));
      }
      case 'get_salary_variance': {
        const a = S.variance.parse(input);
        return dataResult(exec, 'salary_variance', 'Salary variance', await api.getSalaryVariance(exec.ctx, a.currentPeriod, a.previousPeriod));
      }
      case 'get_profile':
        return dataResult(exec, 'profile', 'Profile', await api.getProfile(exec.ctx));
      case 'get_salary_growth':
        return dataResult(exec, 'salary_growth', 'Salary growth', await api.getSalaryGrowth(exec.ctx));
      case 'get_tasks':
        return dataResult(exec, 'tasks', 'Tasks', await api.getTasks(exec.ctx));
      case 'get_team_members':
        return dataResult(exec, 'team_members', 'Team members', await api.getTeamMembers(exec.ctx));
      case 'get_coworker_events': {
        const a = S.coworkerEvents.parse(input);
        const { start, end } = api.monthBounds(a.month ?? today().slice(0, 7));
        return dataResult(exec, 'coworker_events', 'Coworker events', await api.getCoworkerEvents(exec.ctx, start, end));
      }
      case 'get_holidays': {
        const a = S.dateRange.parse(input);
        return dataResult(exec, 'holidays', 'Holidays', await api.getHolidays(exec.ctx, a.fromDate, a.toDate));
      }
      case 'get_calendar_events': {
        const a = S.dateRange.parse(input);
        return dataResult(exec, 'calendar_events', 'Calendar', await api.getCalendarEvents(exec.ctx, a.fromDate, a.toDate));
      }
      case 'get_company_news':
        return dataResult(exec, 'news', 'Company news', await api.getCompanyNews(exec.ctx));
      case 'get_dashboard_banner':
        return dataResult(exec, 'dashboard_banner', 'Announcements', await api.getDashboardBanner(exec.ctx));
      case 'get_payroll_summary': {
        const a = S.fyOptional.parse(input);
        return dataResult(exec, 'payroll_summary', 'Payroll summary', await api.getPayrollSummary(exec.ctx, a.financialYear));
      }
      case 'get_current_ctc': {
        const a = S.periodOptional.parse(input);
        await api.ensureContext(exec.ctx);
        const period = a.payPeriod ?? exec.ctx.currentPayPeriod;
        if (!period) return { content: 'Which pay period should I use? (e.g. "January 2026")', isError: true };
        return dataResult(exec, 'current_ctc', `Current CTC ${period}`, await api.getCurrentCtc(exec.ctx, period, a.financialYear));
      }
      case 'get_flex_breakup': {
        const a = S.periodOptional.parse(input);
        await api.ensureContext(exec.ctx);
        const period = a.payPeriod ?? exec.ctx.currentPayPeriod;
        if (!period) return { content: 'Which pay period should I use? (e.g. "January 2026")', isError: true };
        return dataResult(exec, 'flex_breakup', `Flex breakup ${period}`, await api.getFlexBreakup(exec.ctx, period, a.financialYear));
      }
      case 'get_analytics_pay_info':
        return dataResult(exec, 'analytics_pay_info', 'Pay analytics', await api.getAnalyticsPayInfo(exec.ctx));
      case 'get_declare_tax': {
        const a = S.periodOptional.parse(input);
        await api.ensureContext(exec.ctx);
        const period = a.payPeriod ?? exec.ctx.currentPayPeriod;
        if (!period) return { content: 'Which pay period should I use? (e.g. "January 2026")', isError: true };
        return dataResult(exec, 'declare_tax', `Tax declarations ${period}`, await api.getDeclareTax(exec.ctx, period, a.financialYear));
      }
      case 'get_resignation':
        return dataResult(exec, 'resignation', 'Resignation', await api.getResignation(exec.ctx));
      case 'get_master_change_requests':
        return dataResult(exec, 'master_change_requests', 'Master-change requests', await api.getRequestMasterChanges(exec.ctx));
      case 'get_menu_list':
        return dataResult(exec, 'menu_list', 'Menu list', await api.getMenuList(exec.ctx));
      case 'get_home_page_config':
        return dataResult(exec, 'home_page_config', 'Home page config', await api.getHomePageConfig(exec.ctx));
      case 'get_display_cards':
        return dataResult(exec, 'display_cards', 'Dashboard cards', await api.getDisplayCards(exec.ctx));
      case 'render_chart':
        return renderChart(S.chart.parse(input), exec);
      case 'render_table':
        return renderTable(S.table.parse(input), exec);
      default:
        return { content: `Unknown tool: ${name}`, isError: true };
    }
  } catch (err) {
    if (err instanceof z.ZodError) {
      return { content: `Invalid input: ${err.issues.map((i) => i.message).join('; ')}`, isError: true };
    }
    return errorResult(err);
  }
};

const renderChart = (a: z.infer<typeof S.chart>, exec: ToolExec): ToolResult => {
  const cached = exec.read(a.sourceId);
  if (!cached) return { content: `Unknown sourceId "${a.sourceId}". Call the data tool first.`, isError: true };

  let spec;
  if (a.mode === 'pivot') {
    if (!a.categoryField || !a.seriesField || !a.valueField) {
      return { content: 'pivot mode needs categoryField, seriesField and valueField.', isError: true };
    }
    spec = buildChartPivot({
      rows: cached.rows,
      kind: a.kind,
      title: a.title,
      categoryField: a.categoryField,
      seriesField: a.seriesField,
      valueField: a.valueField,
      seriesInclude: a.seriesInclude,
      note: a.note,
    });
  } else {
    if (!a.xField || !a.valueFields?.length) {
      return { content: 'direct mode needs xField and at least one valueFields entry.', isError: true };
    }
    spec = buildChartDirect({
      rows: cached.rows,
      kind: a.kind,
      title: a.title,
      xField: a.xField,
      valueFields: a.valueFields,
      note: a.note,
    });
  }

  if (spec.data.length === 0) {
    return { content: 'No matching data to chart (check field names / series filter).', isError: true };
  }
  exec.emitArtifact(spec);
  return { content: `Rendered a ${a.kind} chart "${a.title}" with ${spec.data.length} points.` };
};

const renderTable = (a: z.infer<typeof S.table>, exec: ToolExec): ToolResult => {
  const cached = exec.read(a.sourceId);
  if (!cached) return { content: `Unknown sourceId "${a.sourceId}". Call the data tool first.`, isError: true };

  // HTML-document sources (attendance / slab) — parse the embedded table
  // rather than dumping raw markup into a cell. Detected by content, so the
  // payslip's structured rows fall through to the tabular path below.
  const htmlDoc = findHtmlDocument(cached.rows);
  if (htmlDoc) {
    const htmlSpec = htmlToTableSpec(htmlDoc, a.title);
    if (htmlSpec) {
      exec.emitArtifact(htmlSpec);
      return { content: `Rendered a table "${a.title}" with ${htmlSpec.rows.length} rows.` };
    }
    // Couldn't parse a clean grid — skip the table, let the text answer stand.
    return {
      content:
        'This record is a pre-formatted document, not tabular data. Summarize the key figures in text instead of a table.',
    };
  }

  let spec;
  if (a.mode === 'pivot') {
    if (!a.rowField || !a.columnField || !a.valueField) {
      return { content: 'pivot mode needs rowField, columnField and valueField.', isError: true };
    }
    spec = buildTablePivot({
      rows: cached.rows,
      title: a.title,
      rowField: a.rowField,
      columnField: a.columnField,
      valueField: a.valueField,
      rowLabel: a.rowLabel,
      limit: a.limit,
    });
  } else {
    spec = buildTable({ rows: cached.rows, title: a.title, columns: a.columns, limit: a.limit });
  }

  if (spec.rows.length === 0) return { content: 'No rows to tabulate.', isError: true };
  exec.emitArtifact(spec);
  return { content: `Rendered a table "${a.title}" with ${spec.rows.length} rows.` };
};
