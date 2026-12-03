// Contracts for the Employee APIs (reference Chapter 6).
//
// Field names deliberately mirror the raw API payloads (snake_case, legacy
// column names) so the mapping from response → view model stays obvious.
// Numeric fields occasionally arrive as strings from legacy DB functions, so
// amount-like fields are typed `number | string`.

export type ApiNumber = number | string

// §6.1 Reporting To — GET /employees/reporting-to/{char_employeeid}
// Note: this endpoint returns a bare array, not a { data } envelope.
export interface ReportingToEmployee {
  empid: string
  empname: string
  doj: string
  contactno: string
}

// §6.2 Global Variables — GET /employees/global-variables/{char_employeeid}
export interface GlobalVariables {
  char_employeeid: string
  num_branchid: number
  char_companycode: string
  reqmonthyear_payperiod: string
  reqmonthyear_spayperiod: string
  reqyearyear_finanacialyearcode: string
  // Internal employee identifier (EMPMAID). Absent from the §6.2 example in the
  // v2.0 manual, but the live API requires it on other endpoints (see
  // CurrentShiftParams), so we read it opportunistically when present.
  num_employeemainid?: number
  // Branch name. Required by the payslip endpoint (§6.10) but not documented
  // in the §6.2 response — optional until confirmed.
  char_branch?: string
  // Numeric company id. current-ctc and flex-breakup require this rather than
  // char_companycode. Not documented in the §6.2 response, so it is read
  // opportunistically — see the note on companyId in employee-context.ts.
  num_companyid?: number
}

// §6.3 YTD Report — GET /employees/ytd-report
export interface YtdReportParams {
  char_employeeid: string
  char_companycode: string
  reqyearyear_finanacialyearcode: string
}

export interface YtdReportItem {
  item: string
  addordeduct?: string
  month: string
  amount: ApiNumber
}

// §6.4 Leave Report — GET /employees/leave-report/{char_employeeid}
export interface LeaveReportItem {
  recid?: number
  docid: string
  docdate: string
  empname_display: string
  leavedesc: string
  leave_from: string
  leave_to: string
  from_session: string
  to_session: string
  noofdays: number
  pgstatus?: string
  status?: string
}

// §6.6 Attendance Report — GET /employees/attendance-report
//
// The manual documents only the three fields below, but the live API returns a
// 422 when sent just those. `char_companycode` + `num_employeemainid` are added
// to match the pattern every other post-manual endpoint follows. Extra query
// params are ignored by the API, so sending them is safe even if only one is
// actually required — confirm against the 422 body if this still fails.
// UPDATED: the endpoint now takes a plain date range and returns one row per
// day. It previously took branch/company/month and replied with a pre-rendered
// HTML calendar (`att_html`). The employee id comes from the JWT.
export interface AttendanceReportParams {
  attendance_from_date: string // YYYY-MM-DD
  attendance_to_date: string // YYYY-MM-DD
}

export interface AttendanceReportItem {
  empid?: string
  empname?: string
  empstatus?: string
  /** Period totals — the same on every row. */
  total_days?: ApiNumber
  absend_days?: ApiNumber
  holiday_days?: ApiNumber
  leave_days?: ApiNumber
  /** e.g. '01-June-2026'. */
  attendance_date?: string
  punch_in_time?: string | null
  punch_out_time?: string | null
  number_of_hours?: ApiNumber | null
  /** Present | Absent | Week Off | Holiday | Not Punched Out. */
  attendance_code?: string
  [key: string]: unknown
}

// Punch In / Punch Out — GET /employees/punch-in-out
export interface PunchInOutItem {
  empid?: string
  /** YYYY-MM-DD. */
  attendance_date?: string
  latitude?: string | null
  longitude?: string | null
  punch_in_date?: string | null
  /** 24-hour HH:MM:SS. */
  punch_in_time?: string | null
  punch_out_date?: string | null
  punch_out_time?: string | null
  sourceid?: string | null
  in_remark?: string | null
}

// §6.7 Expense Claim Report — GET /employees/expense-claim-report/{char_employeeid}
export interface ExpenseClaimItem {
  ccode: string
  reqcode: string
  empid: string
  empname: string
  expcat: string
  expsubcat: string
  expdate: string
  billno: string
  billamt: ApiNumber
  appramt: ApiNumber
  status: string
  claimedytd: ApiNumber
  claimedamt: ApiNumber
  avbllimit: ApiNumber
}

// §6.8 Vehicle Information Report — GET /employees/vehicle-information-report/{char_employeeid}
export interface VehicleInfoItem {
  empid: string
  empname: string
  vechile_type: string
  engine_capacity: string
  driver_salary: ApiNumber
  fromdt: string
  todt: string
  ownedby: string
}

// §6.9 Leave Balance — GET /employees/leave-balance
export interface LeaveBalanceParams {
  char_employeeid: string
  reqdate_asondate: string
}

export interface LeaveBalanceItem {
  empid: string
  empname: string
  leavedesc_actual: string
  lv_encashment: number
  lv_opening: number
  lv_accrual: number
  lv_taken: number
  balance: number
}

// §6.10 Payslip — GET /employees/payslip
//
// UPDATED (vendor note): the endpoint now returns structured earnings and
// deduction rows instead of a pre-rendered HTML document, and takes three
// parameters instead of six — char_branch, num_branchid and
// reqyearyear_finanacialyearcode are gone.
//
// `reqmonthyear_payperiod` is the long-form label ('July 2025'), NOT the
// 'YYYY-MM' form payroll-summary rows carry. Callers holding an ISO period must
// convert — see formatMonthLong.
export interface PayslipParams {
  char_companycode: string
  char_employeeid: string
  /** Long-form pay period, e.g. 'July 2025'. */
  reqmonthyear_payperiod: string
}

/**
 * One row of the payslip response. Each row zips together an earning (the `a*`
 * fields) and a deduction (the `d*` fields) at the same ordinal position — they
 * are two independent lists travelling side by side, NOT a related pair. The
 * lists rarely have equal length, so either side may be absent on a row: read
 * them apart with splitPayslipRows rather than treating a row as one record.
 */
export interface PayslipRow {
  /** Earning display order. */
  aexeord?: ApiNumber
  /** Earning name, e.g. 'BASIC SALARY'. */
  apaycode?: string
  /** Earning amount for this pay period. */
  aamount?: ApiNumber
  /** Earning year-to-date total. May arrive in scientific notation ('6E+4'). */
  ytdaamount?: ApiNumber
  /** Always 'Add' on the earnings side. */
  aaddordeduct?: string
  /** Deduction display order. */
  dexeord?: ApiNumber
  /** Deduction name, e.g. 'PROVIDENT FUND'. */
  dpaycode?: string
  /** Deduction amount for this pay period. */
  damount?: ApiNumber
  /** Deduction year-to-date total. Note the doubled 'a' — the spelling is the API's. */
  ytddaamount?: ApiNumber
  /** Always 'Deduct' on the deductions side. */
  daddordeduct?: string
  [key: string]: unknown
}

/** One earning or deduction, read off whichever side of a PayslipRow it came from. */
export interface PayslipLine {
  /** Display order as the API sent it; sorts the list and keys the row. */
  order: number
  /** Pay head name, e.g. 'BASIC SALARY'. */
  payCode: string
  /** This period's amount. Null when the API sent nothing parseable. */
  amount: number | null
  /** Year-to-date total. Null when absent. */
  ytdAmount: number | null
}

/** The payslip split into its two independent lists, with totals. */
export interface PayslipBreakdown {
  earnings: PayslipLine[]
  deductions: PayslipLine[]
  /** Sum of `earnings`. */
  grossEarnings: number
  /** Sum of `deductions`. */
  totalDeductions: number
  /** grossEarnings − totalDeductions. */
  netPay: number
  /** YTD sums, for the YTD column totals. */
  ytdGrossEarnings: number
  ytdTotalDeductions: number
  ytdNetPay: number
}

// §6.11 Current Shift — GET /employees/current-shift
//
// NOTE: the v2.0 manual documents only char_employeeid + reqdate_shift_date,
// but the live API rejects that with:
//   422 {"detail":[{"loc":["query","num_employeemainid"],"msg":"Field required"}]}
// The manual's parameter list is stale; num_employeemainid is required.
export interface CurrentShiftParams {
  char_employeeid: string
  reqdate_shift_date: string
  num_employeemainid: number
}

export interface CurrentShiftItem {
  shift_code: string
}

// §6.12 Slab Details — GET /employees/slab-details (returns HTML)
export interface SlabDetailsParams {
  char_country: string
  date_asondate: string
  char_reportname: string
}

export interface SlabDetailsItem {
  get_slab_html_mk: string
}

// §6.13 Salary Variance — GET /employees/salary-variance
export interface SalaryVarianceParams {
  char_companycode: string
  reqmonthyear_spayperiod: string
  reqmonthyear_payperiod: string
  num_employeemainid: number
  num_branchid: number
}

export interface SalaryVarianceItem {
  ptype: string
  pay_cycle_desc: string
  paycode: string
  paydesc: string
  type: string
  compcode: string
  compname: string
  branchname: string
  empid: string
  ename: string
  doj: string
  lastwrkday: string | null
  active: string
  curmonth: ApiNumber
  prvemont: ApiNumber
  var: ApiNumber
  remarks: string
}

// ─────────────────────────────────────────────────────────────────────────────
// Endpoints below were added after the v2.0 manual. Where the vendor supplied a
// sample response (display-cards, off-days, team-members, news) the fields are
// required. Where no sample was supplied (growth, tasks, coworker-events,
// profile, dashboard-banner) every field is OPTIONAL on purpose: the real
// column names come from legacy DB functions and are not yet confirmed. Use the
// API Diagnostics page (/diagnostics) to inspect the live payload, then tighten
// these interfaces. Consumers must tolerate missing fields until then.
// ─────────────────────────────────────────────────────────────────────────────

// The company-code + EMPMAID pair that most of the post-manual endpoints
// require. CONFIRMED by live 422s on growth, tasks, profile and
// dashboard-banner. Both values come from Global Variables, so none of these
// endpoints can be called until that resolves.
export interface CompanyEmployeeParams {
  char_companycode: string
  num_employeemainid: number
}

// Employee Growth — GET /employees/growth
export type GrowthParams = CompanyEmployeeParams

// Salary growth history. CONFIRMED live shape: one row per year with the gross
// figure — { designation, paycode, amount, year }. Extra legacy spellings are
// kept optional so other backends still map. See toGrowthPoints in MyProfile.
export interface GrowthItem {
  year?: ApiNumber
  amount?: ApiNumber
  paycode?: string
  designation?: string
  // Legacy / alternate spellings, tolerated by the normalizer.
  effectivedate?: string
  effective_date?: string
  ctc?: ApiNumber
  annual_ctc?: ApiNumber
  gross?: ApiNumber
  grade?: string
  remarks?: string
  revision_type?: string
  [key: string]: unknown
}

// Employee Tasks / To-Do List — GET /employees/tasks
// Workflow tasks awaiting the employee. Shape unconfirmed.
export interface TaskItem {
  task_id?: ApiNumber
  docid?: string
  task_name?: string
  task_desc?: string
  description?: string
  duedate?: string
  due_date?: string
  status?: string
  priority?: string
  link?: string
  [key: string]: unknown
}

// Coworker Events — GET /employees/coworker-events
//
// CONFIRMED by a live 422: all three params are required. Mind the
// inconsistent naming — `p_month_start_date` has an underscore after the `p`
// but `pmonth_end_date` does not. Both spellings are exactly as the API
// requires; do not "tidy" them.
export interface CoworkerEventsParams {
  pbranchid: number
  p_month_start_date: string // YYYY-MM-DD
  pmonth_end_date: string // YYYY-MM-DD
}

// Birthdays and work anniversaries. Response shape still unconfirmed.
export interface CoworkerEventItem {
  empid?: string
  empname?: string
  employee_name?: string
  event_type?: string
  event_date?: string
  eventdate?: string
  years?: ApiNumber
  [key: string]: unknown
}

// Employee Profile — GET /employees/profile
// Shape unconfirmed; superset of the fields the profile page renders.
export interface ProfileItem {
  empid?: string
  char_employeeid?: string
  empname?: string
  employee_name?: string
  dob?: string
  date_of_birth?: string
  email?: string
  officialemail?: string
  official_email?: string
  doj?: string
  date_of_joining?: string
  effectivedate?: string
  department?: string
  deptname?: string
  designation?: string
  desgname?: string
  grade?: string
  gradename?: string
  costcentre?: string
  cost_centre?: string
  mobile?: string
  contactno?: string
  location?: string
  branchname?: string
  [key: string]: unknown
}

// Dashboard Banner — GET /employees/dashboard-banner
// Banner/promo cards for the dashboard. Shape unconfirmed.
export interface DashboardBannerItem {
  seq_no?: ApiNumber
  title?: string
  banner_title?: string
  subtitle?: string
  banner_desc?: string
  description?: string
  image_url?: string
  link?: string
  banner_type?: string
  [key: string]: unknown
}

// Display Card List — GET /employees/display-cards
// Vendor-documented. `card_details` drives show/hide per the agreed rule.
export interface DisplayCardsParams {
  char_companycode: string
  num_branchid: number
}

export interface DisplayCardItem {
  seq_no: number
  card_name: string
  card_details: number
}

// Off Days — GET /employees/off-days
export interface OffDaysParams {
  leave_from_date: string // YYYY-MM-DD
  leave_to_date: string // YYYY-MM-DD
  num_employeemainid: number
  num_branchid: number
}

// CONFIRMED updated shape: off days now carry a `type` category
// (Holiday / Week Off / Leave) with `off_date` / `off_day_desc` / `off_type`.
// Old holiday_* spellings kept optional so nothing breaks mid-rollout.
export interface OffDayItem {
  type?: string
  off_date?: string
  off_day_desc?: string
  off_type?: string
  effectivedate?: string
  // Legacy spellings.
  holiday_date?: string
  holiday_desc?: string
  holiday_type?: string
  [key: string]: unknown
}

// NPS Declaration — GET /employees/nps-declaration (no params; JWT identifies).
export interface NpsDeclarationItem {
  recordid?: ApiNumber
  empid?: string
  empname?: string
  payperiod?: string
  nps_amount?: ApiNumber
  pran?: string
  [key: string]: unknown
}

// VPF Declaration — GET /employees/vpf-declaration (no params; JWT identifies).
export interface VpfDeclarationItem {
  recordid?: ApiNumber
  empid?: string
  empname?: string
  payperiod?: string
  vpf_per?: ApiNumber
  cal_amount?: ApiNumber
  [key: string]: unknown
}

// Team Members — GET /employees/team-members (no query parameters)
export interface TeamMemberItem {
  username: string
}

// ESS News — GET /employees/news (no query parameters)
export interface NewsItem {
  title: string
  subtitle: string
  modifiedon: string
  link: string
}

// Payroll Summary — GET /employees/payroll-summary
// One row per pay period across a financial year. The employee id comes from
// the JWT; the three parameters below scope the request.
//
// CONFIRMED by a live 422: this endpoint uses short parameter names, NOT the
// `num_employeemainid` / `reqyearyear_finanacialyearcode` / `char_companycode`
// spellings the API note documents and every neighbouring endpoint uses.
export interface PayrollSummaryParams {
  num_empmaid: number
  financialyear: string // e.g. '2025-2026'
  compcode: string
}

export interface PayrollSummaryItem {
  empid?: string
  /** Employee name — the API sends it under `firstname`. */
  firstname?: string
  doj?: string
  finyrcode?: string
  gross?: ApiNumber
  /** Actual net pay. */
  anetpay?: ApiNumber
  /** Total deductions. */
  totded?: ApiNumber
  netpay?: ApiNumber
  /** Salary pay period, e.g. 'APR-2025'. */
  payperiod?: string
  [key: string]: unknown
}

// Resignation dashboard — GET /employees/resignation (no query parameters).
// The action columns arrive as HTML snippets (a Material icon span); they are
// read as availability flags rather than rendered.
export interface ResignationItem {
  empid?: string
  empname?: string
  doj?: string
  department?: string
  designation?: string
  refno?: string | null
  withdrawal_ref?: string | null
  /** Apply-resignation action, when permitted. */
  appres?: string | null
  /** View-resignation action. */
  vwres?: string | null
  /** Withdraw-resignation action. */
  wdres?: string | null
  estatus?: string | null
  [key: string]: unknown
}

// Request Master Changes listing — GET /employees/request-master-changes
// (no query parameters). Shape is marked "subject to change" by the vendor.
export interface RequestMasterChangeItem {
  /** 'DD/MM/YYYY HH:mm:ss'. */
  requestedon?: string
  empid?: string
  empname?: string
  /** What was asked to change, e.g. 'Bank Details'. */
  changetyp?: string
  effective_from?: string
  /** Existing value. */
  change_type_ex?: string
  /** Requested new value. */
  change_type_nw?: string
  /** Attachment file name, when one was uploaded. */
  axp_attach?: string | null
  status?: string
  view?: string
  [key: string]: unknown
}

/** Legacy boolean: 'T' / 'F' (case varies across endpoints). Read via isTrue(). */
export type TFlag = string

// Dynamic Home Page Configuration — GET /employees/home-page-config
// (no query parameters; the JWT identifies the employee).
//
// One row per home-page card: `cards` + `hidden` differ per row, while every
// other field is an employee-level UI preference repeated on every row. Read
// the preferences off the first row — see toUiPreferences().
export interface HomePageConfigItem {
  /** Name of the dashboard card/component, e.g. 'Welcome Card', 'Alert'. */
  cards: string
  /** 'T' = hide this card, 'F' = show it. */
  hidden: TFlag
  /** Font configured for the home page, e.g. 'POPPINS'. */
  font: string
  /** Theme/accent colour, e.g. 'Maroon'. */
  color: string
  /** 'T' = dark (night) mode. */
  night_mode: TFlag
  /** 'default' | 'large' | 'extra large'. */
  text_size: string
  /** 'T' = chatbot enabled. */
  chat_bot: TFlag
  /** Currency display format, e.g. 'Rupees'. */
  currency: string
  /** Number of decimal places to display. */
  decimal: ApiNumber
  /** 'T' = apply thousand separators. */
  apply_coma: TFlag
  /** Preferred UI date format, e.g. 'DD/MM/YYYY'. */
  date_format: string
  [key: string]: unknown
}

// Dynamic Menu List — GET /employees/menu-list (no query parameters).
// Screens/modules the authenticated user may reach, per assigned responsibility.
export interface MenuListItem {
  /** Responsibility/group, e.g. 'ESS_USER'. Spelling matches the API (sic). */
  responsility: string
  /** Internal screen identifier, e.g. 'LEAVE_REQUEST'. */
  screen_id: string
  /** Display name of the screen, e.g. 'Leave Request'. */
  screen_name: string
  /** 't' = transaction, 'i' = inquiry/view. */
  screen_type: string
  /** 'T' = visible to the user. */
  visibility: TFlag
  /** 'T' = the screen is read-only for this user. */
  read_only: TFlag
  [key: string]: unknown
}

// ─── Profile Picture — GET /employees/profile-image ──────────────────────────
// Retrieves the profile image for one employee. Response envelope currently
// unconfirmed; expect either a base64 string, a URL, or a small object wrapper.
// Kept permissive so whatever the backend settles on can be handled at the
// service layer.
export interface ProfileImageParams {
  /** The employee's main ID (numeric). */
  num_employeemainid: number
  /** Image variant to fetch — 'profile' is the only defined value today. */
  ptype: 'profile' | (string & {})
}

export interface ProfileImageItem {
  /** Fully-formed data URL, ready to drop into <img src>. Preferred shape. */
  image_url?: string
  /** Raw base64 payload (without the data URI prefix). */
  image_base64?: string
  /** MIME type when only raw base64 is provided (e.g. 'image/jpeg'). */
  mime_type?: string
  [key: string]: unknown
}

// My Investment Declarations — GET /employees/my-investment-declarations.
export interface MyInvestmentDeclarationsParams {
  num_branchid: number
  /** Financial year, e.g. '2026-2027'. The misspelling is the API's own. */
  reqyearyear_finanacialyearcode: string
  num_employeemainid: number
}

// The response columns are not documented yet, so the row is left open and
// the page reads it through utils/apiFields.ts.
export interface MyInvestmentDeclarationItem {
  [key: string]: unknown
}

// ─── Tax & Investment Declaration — GET /employees/declare-tax ───────────────
// Detailed JSON payload of the employee's declarations, the max limits per
// section, and the particulars under each section. The exact shape is not
// finalised so the outer object is left permissive; the parts the UI relies on
// (section list, limit per section, particulars per section, current declared
// amount) are named where confirmed and defaulted where not.
export interface DeclareTaxParams {
  char_companycode: string
  num_companyid: number
  num_branchid: number
  /** Financial year, e.g. '2025-2026'. */
  pfinancial_year: string
  /** Pay period label, e.g. 'July 2025'. */
  ppayperiod: string
  num_employeemainid: number
}

/** A single particular the employee may declare against — e.g. LIC premium,
 *  ELSS, principal repayment. */
export interface DeclareTaxParticular {
  /** Stable identifier (row id / master code) — used for React keys and
   *  reconciling backend responses to UI form state. */
  id?: string | number
  /** Human label shown in the row. */
  name?: string
  particular?: string
  /** The amount the employee has declared this year. */
  declared_amount?: number | string
  amount?: number | string
  /** Optional per-particular ceiling. */
  max_limit?: number | string
  [key: string]: unknown
}

/** One section of the tax declaration — e.g. Section 80C, Other Income, etc. */
export interface DeclareTaxSection {
  /** Stable identifier (section code such as '80C') for React keys. */
  id?: string | number
  section_code?: string
  /** Display heading — 'Section 80C', 'Other Income', 'Section 80CCC to 80U'. */
  name?: string
  section_name?: string
  title?: string
  /** Section-level ceiling (e.g. 150000 for 80C). */
  max_limit?: number | string
  limit?: number | string
  /** Sum of `declared_amount` across `particulars`, when the backend supplies
   *  it. Otherwise the UI derives it. */
  declared_total?: number | string
  /** Rows under this section. */
  particulars?: DeclareTaxParticular[]
  items?: DeclareTaxParticular[]
  [key: string]: unknown
}

/** Whole /declare-tax response for one employee/period. The backend is still
 *  finalising the wrapper, so extra fields (e.g. regime, gross income) are
 *  tolerated via the index signature. */
export interface DeclareTaxResponse {
  sections?: DeclareTaxSection[]
  regime?: string
  gross_income?: number | string
  [key: string]: unknown
}
