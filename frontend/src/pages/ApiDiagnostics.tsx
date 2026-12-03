import { useState, useSyncExternalStore } from 'react'
import { useEmployee } from '../context/employee-context'
import {
  getApiLog,
  subscribeApiLog,
  clearApiLog,
  exportApiLog,
  type ApiLogEntry,
} from '../services/apiLog'
import { employeeService } from '../services/employee.service'
import { attendancePunchService } from '../services/attendance-punch.service'
import { FORMS, formsService } from '../services/forms.service'
import { payrollService } from '../services/payroll.service'
import { calendarService } from '../services/calendar.service'
import { healthService } from '../services/health.service'
import { getEmployeeId } from '../services/session'
import { PageHead } from '../components/reports'
import './ApiDiagnostics.css'

// API Diagnostics — a manual test harness for every endpoint the app talks to.
//
// Each row calls the SAME service function the real page uses, so a green row
// proves the service layer, the auth interceptor, the request params and the
// response envelope all work end to end. Anything red here will also be broken
// on the page listed in the "Used by" column.
//
// This page is read-only: nothing here mutates data. `POST /auth/login` is
// listed but not runnable — it needs credentials and is exercised by the login
// screen itself.

type RunState = 'idle' | 'running' | 'ok' | 'error'

interface RunResult {
  state: RunState
  ms?: number
  count?: number
  payload?: unknown
  message?: string
  /** Query params a 422 reported as missing. */
  missing?: string[]
}

interface ApiCheck {
  /** Row number matching the vendor's endpoint list. */
  no: string
  name: string
  method: string
  path: string
  /** Page that consumes this endpoint in the real app. */
  usedBy: string
  /** null when the check can run; a reason string when it cannot. */
  blocked: string | null
  run?: () => Promise<unknown>
}

// ISO date helpers for the range-based endpoints.
//
// Built from local date parts rather than toISOString(), which converts to UTC
// first — in IST (UTC+5:30) a local midnight becomes the PREVIOUS day, so a
// month range would start and end one day early.
const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const today = () => iso(new Date())
const monthStart = () => {
  const d = new Date()
  return iso(new Date(d.getFullYear(), d.getMonth(), 1))
}
const monthEnd = () => {
  const d = new Date()
  return iso(new Date(d.getFullYear(), d.getMonth() + 1, 0))
}

/** Row count for arrays; 1 for a single object; 0 for null. */
const countOf = (value: unknown): number =>
  Array.isArray(value) ? value.length : value == null ? 0 : 1

export default function ApiDiagnostics() {
  const {
    employeeId,
    employeeMainId,
    companyCode,
    companyId,
    branchId,
    branchName,
    payPeriod,
    sPayPeriod,
    financialYear,
    loading: contextLoading,
    error: contextError,
  } = useEmployee()

  const [results, setResults] = useState<Record<string, RunResult>>({})
  const [expanded, setExpanded] = useState<string | null>(null)
  const [runningAll, setRunningAll] = useState(false)

  // Live view of the shared API log. Captures traffic from every page, not just
  // the runs triggered here.
  const log = useSyncExternalStore(subscribeApiLog, getApiLog)
  const [logOpen, setLogOpen] = useState(false)
  const [expandedLog, setExpandedLog] = useState<number | null>(null)

  // Reason strings for checks whose parameters are not available yet. Global
  // Variables (§6.2) supplies most of them, so it is worth running first.
  const needEmployee = employeeId ? null : 'Employee id missing from JWT'
  const needContext =
    companyCode && branchId !== null
      ? null
      : 'Waiting on Global Variables (company code / branch id)'
  const needMainId =
    employeeMainId !== null ? null : 'num_employeemainid unavailable'
  const needPeriods =
    payPeriod && sPayPeriod ? null : 'Pay periods unavailable'
  const needFy = financialYear ? null : 'Financial year unavailable'
  // current-ctc and flex-breakup want the NUMERIC company id, which Global
  // Variables is not documented as returning — so this can legitimately block.
  const needCompanyId =
    companyId !== null ? null : 'num_companyid not returned by Global Variables'

  const checks: ApiCheck[] = [
    {
      no: '1',
      name: 'Login',
      method: 'POST',
      path: '/v1/auth/login',
      usedBy: 'Login page (useAuth)',
      blocked: 'Needs credentials — exercised by the login screen',
    },
    {
      no: '2',
      name: 'Health Check',
      method: 'GET',
      path: '/health',
      usedBy: 'This page only',
      blocked: null,
      run: () => healthService.health(),
    },
    {
      no: '3',
      name: 'Readiness Check',
      method: 'GET',
      path: '/ready',
      usedBy: 'This page only',
      blocked: null,
      run: () => healthService.ready(),
    },
    {
      no: '3b',
      name: 'RabbitMQ Readiness',
      method: 'GET',
      path: '/ready/rmq',
      usedBy: 'This page only',
      blocked: null,
      run: () => healthService.readyRmq(),
    },
    {
      no: '4',
      name: 'Employee Reporting To',
      method: 'GET',
      path: '/v1/employees/reporting-to/{id}',
      usedBy: 'My Team',
      blocked: needEmployee,
      run: () => employeeService.reportingTo(employeeId as string),
    },
    {
      no: '5',
      name: 'Global Variables',
      method: 'GET',
      path: '/v1/employees/global-variables/{id}',
      usedBy: 'EmployeeProvider (all pages)',
      blocked: getEmployeeId() ? null : 'Employee id missing from JWT',
      run: () => employeeService.globalVariables(getEmployeeId() as string),
    },
    {
      no: '6',
      name: 'Employee YTD Report',
      method: 'GET',
      path: '/v1/employees/ytd-report',
      usedBy: 'YTD Report',
      blocked: needEmployee ?? needContext ?? needFy,
      run: () =>
        employeeService.ytdReport({
          char_employeeid: employeeId as string,
          char_companycode: companyCode as string,
          reqyearyear_finanacialyearcode: financialYear as string,
        }),
    },
    {
      no: '7',
      name: 'Employee Leave Report',
      method: 'GET',
      path: '/v1/employees/leave-report/{id}',
      usedBy: 'Leave Details',
      blocked: needEmployee,
      run: () => employeeService.leaveReport(employeeId as string),
    },
    {
      no: '8',
      name: 'Subordinate Leave Report',
      method: 'GET',
      path: '/v1/employees/subordinate-leave-report/{id}',
      usedBy: 'Team Leave Requests',
      blocked: needEmployee,
      run: () => employeeService.subordinateLeaveReport(employeeId as string),
    },
    {
      no: '9',
      name: 'Attendance Report',
      method: 'GET',
      path: '/v1/employees/attendance-report',
      usedBy: 'Attendance Report',
      blocked: null,
      run: () =>
        employeeService.attendanceReport({
          attendance_from_date: monthStart(),
          attendance_to_date: monthEnd(),
        }),
    },
    {
      no: '10',
      name: 'Expense Claim Report',
      method: 'GET',
      path: '/v1/employees/expense-claim-report/{id}',
      usedBy: 'Expense Claim Status',
      blocked: needEmployee,
      run: () => employeeService.expenseClaimReport(employeeId as string),
    },
    {
      no: '11',
      name: 'Vehicle Information Report',
      method: 'GET',
      path: '/v1/employees/vehicle-information-report/{id}',
      usedBy: 'Vehicle Information',
      blocked: needEmployee,
      run: () => employeeService.vehicleInformationReport(employeeId as string),
    },
    {
      no: '12',
      name: 'Leave Balance',
      method: 'GET',
      path: '/v1/employees/leave-balance',
      usedBy: 'Leave Balances',
      blocked: needEmployee,
      run: () =>
        employeeService.leaveBalance({
          char_employeeid: employeeId as string,
          reqdate_asondate: today(),
        }),
    },
    {
      no: '13',
      name: 'Employee Payslip',
      method: 'GET',
      path: '/v1/employees/payslip',
      usedBy: 'Pay Slip',
      blocked: needEmployee ?? needContext ?? needPeriods,
      run: () =>
        employeeService.payslip({
          char_companycode: companyCode as string,
          char_employeeid: employeeId as string,
          reqmonthyear_payperiod: payPeriod as string,
        }),
    },
    {
      no: '14',
      name: 'Current Shift',
      method: 'GET',
      path: '/v1/employees/current-shift',
      usedBy: 'Standard Hours',
      blocked: needEmployee ?? needMainId,
      run: () =>
        employeeService.currentShift({
          char_employeeid: employeeId as string,
          reqdate_shift_date: today(),
          num_employeemainid: employeeMainId as number,
        }),
    },
    {
      no: '15',
      name: 'Slab Details',
      method: 'GET',
      path: '/v1/employees/slab-details',
      usedBy: 'Slab Details',
      blocked: null,
      run: () =>
        employeeService.slabDetails({
          char_country: 'IND',
          date_asondate: today(),
          char_reportname: 'IncomeTax',
        }),
    },
    {
      no: '16',
      name: 'Salary Variance',
      method: 'GET',
      path: '/v1/employees/salary-variance',
      usedBy: 'Salary Variance',
      blocked: needContext ?? needPeriods ?? needMainId,
      run: () =>
        employeeService.salaryVariance({
          char_companycode: companyCode as string,
          reqmonthyear_spayperiod: sPayPeriod as string,
          reqmonthyear_payperiod: payPeriod as string,
          num_employeemainid: employeeMainId as number,
          num_branchid: branchId as number,
        }),
    },
    {
      no: '17',
      name: 'Employee Growth',
      method: 'GET',
      path: '/v1/employees/growth',
      usedBy: 'My Profile',
      blocked: needContext ?? needMainId,
      run: () =>
        employeeService.growth({
          char_companycode: companyCode as string,
          num_employeemainid: employeeMainId as number,
        }),
    },
    {
      no: '18',
      name: 'Employee Tasks / To-Do',
      method: 'GET',
      path: '/v1/employees/tasks',
      usedBy: 'Dashboard',
      blocked: needContext ?? needMainId,
      run: () =>
        employeeService.tasks({
          char_companycode: companyCode as string,
          num_employeemainid: employeeMainId as number,
        }),
    },
    {
      no: '19',
      name: 'Coworker Events',
      method: 'GET',
      path: '/v1/employees/coworker-events',
      usedBy: 'Dashboard',
      blocked: needContext,
      run: () =>
        employeeService.coworkerEvents({
          pbranchid: branchId as number,
          p_month_start_date: monthStart(),
          pmonth_end_date: monthEnd(),
        }),
    },
    {
      no: '20',
      name: 'Employee Profile',
      method: 'GET',
      path: '/v1/employees/profile',
      usedBy: 'My Profile',
      blocked: needContext ?? needMainId,
      run: () =>
        employeeService.profile({
          char_companycode: companyCode as string,
          num_employeemainid: employeeMainId as number,
        }),
    },
    {
      no: '21',
      name: 'Dashboard Banner',
      method: 'GET',
      path: '/v1/employees/dashboard-banner',
      usedBy: 'Dashboard',
      blocked: needContext ?? needMainId,
      run: () =>
        employeeService.dashboardBanner({
          char_companycode: companyCode as string,
          num_employeemainid: employeeMainId as number,
        }),
    },
    {
      no: '22',
      name: 'IT Computation',
      method: 'GET',
      path: '/v1/payroll/it-computation',
      usedBy: 'IT Computation',
      blocked: needEmployee ?? needPeriods ?? needFy,
      run: () =>
        payrollService.itComputation({
          char_employeeid: employeeId as string,
          reqmonthyear_payperiod: payPeriod as string,
          reqyearyear_finanacialyearcode: financialYear as string,
        }),
    },
    {
      no: '23',
      name: 'Calendar Events',
      method: 'GET',
      path: '/v1/calendar/events',
      usedBy: 'Calendar',
      blocked: null,
      run: () =>
        calendarService.eventsRaw({
          from_date: monthStart(),
          to_date: monthEnd(),
        }),
    },
    {
      no: '24',
      name: 'Display Card List',
      method: 'GET',
      path: '/v1/employees/display-cards',
      usedBy: 'Dashboard',
      blocked: needContext,
      run: () =>
        employeeService.displayCards({
          char_companycode: companyCode as string,
          num_branchid: branchId as number,
        }),
    },
    {
      no: '25',
      name: 'Off Days',
      method: 'GET',
      path: '/v1/employees/off-days',
      usedBy: 'Leave Request',
      blocked: needMainId ?? needContext,
      run: () =>
        employeeService.offDays({
          leave_from_date: monthStart(),
          leave_to_date: monthEnd(),
          num_employeemainid: employeeMainId as number,
          num_branchid: branchId as number,
        }),
    },
    {
      no: '26',
      name: 'Team Members',
      method: 'GET',
      path: '/v1/employees/team-members',
      usedBy: 'My Team',
      blocked: null,
      run: () => employeeService.teamMembers(),
    },
    {
      no: '27',
      name: 'ESS News',
      method: 'GET',
      path: '/v1/employees/news',
      usedBy: 'Dashboard',
      blocked: null,
      run: () => employeeService.news(),
    },
    {
      no: '28',
      name: 'NPS Declaration',
      method: 'GET',
      path: '/v1/employees/nps-declaration',
      usedBy: 'NPS Declarations',
      blocked: null,
      run: () => employeeService.npsDeclaration(),
    },
    {
      no: '29',
      name: 'VPF Declaration',
      method: 'GET',
      path: '/v1/employees/vpf-declaration',
      usedBy: 'VPF Declarations',
      blocked: null,
      run: () => employeeService.vpfDeclaration(),
    },
    {
      no: '30',
      name: 'Home Page Config',
      method: 'GET',
      path: '/v1/employees/home-page-config',
      usedBy: 'Dashboard, TopBar theme, formats',
      blocked: null,
      run: () => employeeService.homePageConfig(),
    },
    {
      no: '31',
      name: 'Menu List',
      method: 'GET',
      path: '/v1/employees/menu-list',
      usedBy: 'Sidebar',
      blocked: null,
      run: () => employeeService.menuList(),
    },
    {
      no: '32',
      name: 'Payroll Summary',
      method: 'GET',
      path: '/v1/employees/payroll-summary',
      usedBy: 'Pay Slip',
      blocked: needContext ?? needMainId ?? needFy,
      run: () =>
        employeeService.payrollSummary({
          num_empmaid: employeeMainId as number,
          financialyear: financialYear as string,
          compcode: companyCode as string,
        }),
    },

    {
      no: '38',
      name: 'Resignation Dashboard',
      method: 'GET',
      path: '/v1/employees/resignation',
      usedBy: 'Apply Resignation',
      blocked: null,
      run: () => employeeService.resignation(),
    },
    {
      no: '39',
      name: 'Request Master Changes',
      method: 'GET',
      path: '/v1/employees/request-master-changes',
      usedBy: 'Request Master Changes Listing',
      blocked: null,
      run: () => employeeService.requestMasterChanges(),
    },
    {
      no: '44',
      name: 'My Investment Declarations',
      method: 'GET',
      path: '/v1/employees/my-investment-declarations',
      usedBy: 'My Investment Declarations',
      blocked: needContext ?? needMainId ?? needFy,
      run: () =>
        employeeService.myInvestmentDeclarations({
          num_branchid: branchId as number,
          reqyearyear_finanacialyearcode: financialYear as string,
          num_employeemainid: employeeMainId as number,
        }),
    },

    /* ─── Form (write) API — a separate service, see formsApi.ts ───
     *
     * Only the non-mutating calls are listed: /template, /describe and /lookup
     * report a form's shape or its option lists without changing anything.
     * /execute and /delete are deliberately absent — a diagnostics "Run all"
     * must never create or destroy records. */
    {
      no: '33',
      name: 'Form Template · shift change',
      method: 'POST',
      path: '/v1/template (esssh)',
      usedBy: 'Shift Change Request',
      blocked: null,
      run: () => formsService.template(FORMS.shiftChange),
    },
    {
      no: '34',
      name: 'Form Describe · shift change',
      method: 'POST',
      path: '/v1/describe (esssh)',
      usedBy: 'Shift Change Request',
      blocked: null,
      run: () => formsService.describe(FORMS.shiftChange),
    },
    {
      no: '35',
      name: 'Form Describe · expense claim',
      method: 'POST',
      path: '/v1/describe (expcl)',
      usedBy: 'Expense Claim Request',
      blocked: null,
      run: () => formsService.describe(FORMS.expenseClaim),
    },
    {
      no: '36',
      name: 'Form Describe · NPS',
      method: 'POST',
      path: '/v1/describe (npsde)',
      usedBy: 'NPS Declarations',
      blocked: null,
      run: () => formsService.describe(FORMS.npsDeclaration),
    },
    {
      no: '37',
      name: 'Form Describe · VPF',
      method: 'POST',
      path: '/v1/describe (vpfde)',
      usedBy: 'VPF Declarations',
      blocked: null,
      run: () => formsService.describe(FORMS.vpfDeclaration),
    },
    {
      no: '38',
      name: 'Form Lookup · shift codes',
      method: 'POST',
      path: '/v1/lookup (esssh.shift_code)',
      usedBy: 'Shift Change Request',
      blocked: null,
      // Today's date, so the check exercises the dependency the field has on
      // shift_date rather than asking for an unfiltered list.
      run: () =>
        formsService.lookup(FORMS.shiftChange, 'shift_code', {
          shift_date: new Date().toISOString().slice(0, 10),
        }),
    },
    {
      no: '40',
      name: 'Analytics Pay Info',
      method: 'GET',
      path: '/v1/payroll/analytics/pay-info-details',
      usedBy: 'Analytics',
      blocked: needContext ?? needMainId,
      run: () =>
        payrollService.analyticsPayInfo({
          char_companycode: companyCode as string,
          num_employeemainid: employeeMainId as number,
        }),
    },
    {
      no: '41',
      name: 'Current CTC',
      method: 'GET',
      path: '/v1/payroll/current-ctc',
      usedBy: 'Current CTC',
      blocked: needCompanyId ?? needContext ?? needMainId ?? needPeriods ?? needFy,
      run: () =>
        payrollService.currentCtc({
          num_companyid: companyId as number,
          num_branchid: branchId as number,
          financial_year: financialYear as string,
          reqmonthyear_payperiod: payPeriod as string,
          num_employeemainid: employeeMainId as number,
        }),
    },
    {
      no: '42',
      name: 'Flexi Breakup',
      method: 'GET',
      path: '/v1/payroll/flex-breakup',
      usedBy: 'Flexi Breakup',
      blocked: needCompanyId ?? needContext ?? needMainId ?? needPeriods ?? needFy,
      run: () =>
        payrollService.flexBreakup({
          char_companycode: companyCode as string,
          num_companyid: companyId as number,
          num_branchid: branchId as number,
          financial_year: financialYear as string,
          reqmonthyear_payperiod: payPeriod as string,
          num_employeemainid: employeeMainId as number,
        }),
    },
    {
      no: '39',
      name: 'Form Lookup · expense sub categories',
      method: 'POST',
      path: '/v1/lookup (expcl.expsubcat)',
      usedBy: 'Expense Claim Request',
      blocked: null,
      run: () =>
        formsService.lookup(FORMS.expenseClaim, 'expsubcat', {
          expcat: 'Meal and Entertainment Expenses',
        }),
    },
    {
      no: '43',
      name: 'Punch In / Out',
      method: 'GET',
      path: '/v1/employees/punch-in-out',
      usedBy: 'Dashboard',
      blocked: null,
      run: () => attendancePunchService.status(today()),
    },
  ]

  const runCheck = async (check: ApiCheck) => {
    if (!check.run || check.blocked) return
    setResults((r) => ({ ...r, [check.no]: { state: 'running' } }))
    const started = performance.now()
    try {
      const payload = await check.run()
      setResults((r) => ({
        ...r,
        [check.no]: {
          state: 'ok',
          ms: Math.round(performance.now() - started),
          count: countOf(payload),
          payload,
        },
      }))
    } catch (err) {
      const body = (err as { response?: { data?: unknown } })?.response?.data
      setResults((r) => ({
        ...r,
        [check.no]: {
          state: 'error',
          ms: Math.round(performance.now() - started),
          message: describeError(err),
          missing: missingQueryParams(body),
        },
      }))
    }
  }

  // Sequential on purpose — one call at a time keeps the failing endpoint
  // obvious and stays well inside the 60 req/min limit on /news.
  const runAll = async () => {
    setRunningAll(true)
    for (const check of checks) {
      if (check.run && !check.blocked) await runCheck(check)
    }
    setRunningAll(false)
  }

  const summary = checks.reduce(
    (acc, c) => {
      const state = results[c.no]?.state
      if (state === 'ok') acc.ok += 1
      else if (state === 'error') acc.failed += 1
      else if (c.blocked) acc.blocked += 1
      else acc.untested += 1
      return acc
    },
    { ok: 0, failed: 0, blocked: 0, untested: 0 }
  )

  return (
    <div className="report-page wide-page api-diag">
      <PageHead
        title="API Diagnostics"
        sub="Run every backend endpoint the app depends on"
      />

      <div className="ad-bar">
        <button
          type="button"
          className="form-btn form-btn-primary"
          onClick={runAll}
          disabled={runningAll || contextLoading}
        >
          {runningAll ? 'Running…' : 'Run all'}
        </button>
        <button
          type="button"
          className="form-btn form-btn-secondary"
          onClick={() => setResults({})}
          disabled={runningAll}
        >
          Clear
        </button>
        <div className="ad-summary">
          <span className="ad-pill ad-pill--ok">{summary.ok} passed</span>
          <span className="ad-pill ad-pill--err">{summary.failed} failed</span>
          <span className="ad-pill">{summary.blocked} blocked</span>
          <span className="ad-pill">{summary.untested} untested</span>
        </div>
      </div>

      {/* The context every parameterized call depends on. */}
      <div className="ad-context">
        <span className="ad-context-title">Session context</span>
        {contextError && <span className="ad-context-err">{contextError}</span>}
        <div className="ad-context-grid">
          <ContextValue label="employeeId" value={employeeId} />
          <ContextValue label="num_employeemainid" value={employeeMainId} />
          <ContextValue label="char_companycode" value={companyCode} />
          <ContextValue label="num_branchid" value={branchId} />
          <ContextValue label="char_branch" value={branchName} />
          <ContextValue label="payPeriod" value={payPeriod} />
          <ContextValue label="sPayPeriod" value={sPayPeriod} />
          <ContextValue label="financialYear" value={financialYear} />
        </div>
      </div>

      <div className="ad-list">
        {checks.map((check) => {
          const result = results[check.no] ?? { state: 'idle' as RunState }
          const open = expanded === check.no
          return (
            <div className={`ad-row ad-row--${result.state}`} key={check.no}>
              <div className="ad-row-main">
                <span className="ad-no">{check.no}</span>
                <span className={`ad-method ad-method--${check.method.toLowerCase()}`}>
                  {check.method}
                </span>
                <div className="ad-id">
                  <span className="ad-name">{check.name}</span>
                  <code className="ad-path">{check.path}</code>
                </div>
                <span className="ad-usedby">{check.usedBy}</span>
                <span className={`ad-status ad-status--${result.state}`}>
                  {statusLabel(result, check)}
                </span>
                <div className="ad-actions">
                  {check.run && (
                    <button
                      type="button"
                      className="ad-run"
                      onClick={() => runCheck(check)}
                      disabled={
                        Boolean(check.blocked) ||
                        result.state === 'running' ||
                        runningAll
                      }
                      title={check.blocked ?? 'Run this endpoint'}
                    >
                      {result.state === 'running' ? '…' : 'Run'}
                    </button>
                  )}
                  {(result.payload !== undefined || result.message) && (
                    <button
                      type="button"
                      className="ad-toggle"
                      onClick={() => setExpanded(open ? null : check.no)}
                    >
                      {open ? 'Hide' : 'View'}
                    </button>
                  )}
                </div>
              </div>

              {check.blocked && result.state === 'idle' && (
                <p className="ad-blocked">{check.blocked}</p>
              )}

              {/* A 422 names the params it wants — show them without expanding. */}
              {result.missing && result.missing.length > 0 && (
                <p className="ad-missing">
                  Missing required query params:
                  {result.missing.map((name) => (
                    <code key={name}>{name}</code>
                  ))}
                </p>
              )}

              {open && (
                <pre className="ad-payload">
                  {result.message ?? safeJson(result.payload)}
                </pre>
              )}
            </div>
          )
        })}
      </div>

      {/* ─── Request log ─── */}
      <div className="ad-log">
        <div className="ad-log-head">
          <button
            type="button"
            className="ad-log-toggle"
            onClick={() => setLogOpen((v) => !v)}
            aria-expanded={logOpen}
          >
            <span className={`ad-chevron${logOpen ? ' open' : ''}`}>▸</span>
            Request log
            <span className="ad-log-count">{log.length}</span>
          </button>
          <div className="ad-log-actions">
            <button type="button" className="ad-toggle" onClick={copyLog}>
              Copy JSON
            </button>
            <button type="button" className="ad-toggle" onClick={downloadLog}>
              Download
            </button>
            <button
              type="button"
              className="ad-toggle"
              onClick={() => {
                clearApiLog()
                setExpandedLog(null)
              }}
            >
              Clear
            </button>
          </div>
        </div>

        <p className="ad-log-note">
          Every API call the app makes, newest first — including calls from other
          pages. Kept for this browser tab across reloads. Auth headers are never
          recorded.
        </p>

        {logOpen && (
          <div className="ad-log-list">
            {log.length === 0 && (
              <p className="ad-blocked">No requests recorded yet.</p>
            )}
            {log.map((entry) => (
              <LogRow
                key={entry.id}
                entry={entry}
                open={expandedLog === entry.id}
                onToggle={() =>
                  setExpandedLog(expandedLog === entry.id ? null : entry.id)
                }
              />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

/** One line of the request log, expandable to the recorded body. */
function LogRow({
  entry,
  open,
  onToggle,
}: {
  entry: ApiLogEntry
  open: boolean
  onToggle: () => void
}) {
  return (
    <div className={`ad-log-row${entry.ok ? '' : ' is-fail'}`}>
      <button type="button" className="ad-log-line" onClick={onToggle}>
        <span className="ad-log-time">{entry.time.slice(11, 19)}</span>
        <span className={`ad-method ad-method--${entry.method.toLowerCase()}`}>
          {entry.method}
        </span>
        <code className="ad-log-url">{entry.url}</code>
        <span className={`ad-log-status${entry.ok ? '' : ' is-fail'}`}>
          {entry.status ?? 'ERR'}
        </span>
        <span className="ad-log-ms">{entry.ms}ms</span>
        {entry.count !== undefined && (
          <span className="ad-log-rows">{entry.count} row(s)</span>
        )}
      </button>
      {open && (
        <pre className="ad-payload">
          {safeJson({
            params: entry.params,
            error: entry.error,
            body: entry.body,
          })}
        </pre>
      )}
    </div>
  )
}

/** Copy the full log to the clipboard. */
const copyLog = () => {
  void navigator.clipboard?.writeText(exportApiLog())
}

/** Save the full log as a .json file. */
const downloadLog = () => {
  const blob = new Blob([exportApiLog()], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'payazzure-api-log.json'
  a.click()
  URL.revokeObjectURL(url)
}

function ContextValue({
  label,
  value,
}: {
  label: string
  value: string | number | null
}) {
  const missing = value === null || value === undefined || value === ''
  return (
    <div className="ad-context-item">
      <span className="ad-context-key">{label}</span>
      <span className={`ad-context-val${missing ? ' is-missing' : ''}`}>
        {missing ? 'missing' : String(value)}
      </span>
    </div>
  )
}

const statusLabel = (result: RunResult, check: ApiCheck): string => {
  if (result.state === 'running') return 'Running…'
  if (result.state === 'ok') return `${result.count} row(s) · ${result.ms}ms`
  if (result.state === 'error') return `Failed · ${result.ms}ms`
  return check.blocked ? 'Blocked' : 'Not run'
}

/**
 * A FastAPI 422 body lists every rejected field as
 * `{ type, loc: ["query", "<name>"], msg }`. Pull the query-param names out so
 * an undocumented endpoint tells us its own contract.
 */
const missingQueryParams = (body: unknown): string[] => {
  const detail = (body as { detail?: unknown })?.detail
  if (!Array.isArray(detail)) return []
  return detail
    .map((item) => {
      const loc = (item as { loc?: unknown })?.loc
      if (!Array.isArray(loc)) return null
      const [where, name] = loc
      return where === 'query' && typeof name === 'string' ? name : null
    })
    .filter((n): n is string => n !== null)
}

/** Axios errors carry the useful detail on `response.data`. */
const describeError = (err: unknown): string => {
  const e = err as {
    message?: string
    response?: { status?: number; statusText?: string; data?: unknown }
  }
  const status = e?.response?.status
  const head = status
    ? `HTTP ${status} ${e.response?.statusText ?? ''}`.trim()
    : (e?.message ?? 'Request failed')
  const body = e?.response?.data
  if (body === undefined) return head

  // Lead with the actionable line — these are the params the endpoint wants.
  const missing = missingQueryParams(body)
  const hint = missing.length
    ? `\n\nREQUIRED QUERY PARAMS (copy these names verbatim):\n  ${missing.join('\n  ')}`
    : ''

  return `${head}${hint}\n\n${safeJson(body)}`
}

/** Pretty-print, truncating very large payloads (payslip HTML runs long). */
const safeJson = (value: unknown): string => {
  try {
    const text = JSON.stringify(value, null, 2) ?? String(value)
    return text.length > 20000
      ? `${text.slice(0, 20000)}\n\n… truncated (${text.length} chars total)`
      : text
  } catch {
    return String(value)
  }
}
