# API Integration Map

Every backend endpoint the frontend consumes, and exactly where it is wired up.
Use this as the test checklist — work down the table, open each route, confirm
the data renders.

- **Base URL**: `VITE_API_BASE_URL` (currently `https://api.payazzure.com/api`).
  Set in [.env](../.env).
- **Auth**: the Bearer token is attached to every request by the Axios request
  interceptor in [src/services/api.ts](../src/services/api.ts). A `401` clears
  the token and drops the user back to login.
- **Path registry**: all paths live in
  [src/services/endpoints.ts](../src/services/endpoints.ts). No path strings are
  hardcoded inside pages.
- **Envelope**: most endpoints return `{ "data": [ ... ] }`. Services unwrap it
  and return the inner array. `reporting-to` is the one exception — it returns a
  bare array.

## Fastest way to test everything

Navigate directly to **`/diagnostics`** — type it in the address bar. It is a
developer tool and is deliberately not linked from the sidebar, so end users
never see it. It lists all 27 endpoints
and calls the *same service functions the real pages use*. Press **Run all** to
fire them sequentially, or **Run** on a single row. Each row shows HTTP status,
row count, response time, and the raw JSON payload.

If a row is green there, the page in the "Used by" column will work. If it is
red, the failure is in the backend or the parameters — not in the page.

The page also prints the **session context** (`employeeId`, `num_employeemainid`,
`char_companycode`, `num_branchid`, `char_branch`, pay periods, financial year).
Several endpoints are marked *Blocked* until these resolve, because they are
required query parameters. They all come from **Global Variables (#5)** — so if
that call fails, roughly half the app has no parameters to send. Test #5 first.

---

## Integration table

| # | Endpoint | Where it is called | Route to test | Notes |
|---|---|---|---|---|
| 1 | `POST /v1/auth/login` | [useAuth.ts:18](../src/hooks/useAuth.ts#L18) → [auth.service.ts](../src/services/auth.service.ts) | `/login` | Two-step login. Stores the JWT in localStorage. |
| 2 | `GET /health` | [health.service.ts:17](../src/services/health.service.ts#L17) | `/diagnostics` | Public. Called at the domain root, outside `/api`. |
| 3 | `GET /ready` | [health.service.ts:25](../src/services/health.service.ts#L25) | `/diagnostics` | Requires JWT. DB readiness. |
| 4 | `GET /v1/employees/reporting-to/{id}` | [MyTeam.tsx:38](../src/pages/team/MyTeam.tsx#L38) | `/team/my-team` | Returns a **bare array**, not an envelope. |
| 5 | `GET /v1/employees/global-variables/{id}` | [EmployeeProvider.tsx:16](../src/context/EmployeeProvider.tsx#L16) | any page (runs on login) | **Test this first.** Supplies params for #6, #9, #13, #16, #22, #24, #25. |
| 6 | `GET /v1/employees/ytd-report` | [EmployeeYTDReport.tsx:78](../src/pages/payroll/EmployeeYTDReport.tsx#L78) | `/payroll-reports/ytd-report` | Needs company code + financial year. |
| 7 | `GET /v1/employees/leave-report/{id}` | [LeaveDetails.tsx:31](../src/pages/LeaveDetails.tsx#L31) | `/leave-details` | |
| 8 | `GET /v1/employees/subordinate-leave-report/{id}` | [TeamLeave.tsx:34](../src/pages/team/TeamLeave.tsx#L34) | `/team/leave-requests` | Empty for non-managers. |
| 9 | `GET /v1/employees/attendance-report` | [AttendanceReport.tsx:43](../src/pages/AttendanceReport.tsx#L43) | `/time-attendance/attendance-report` | Returns pre-rendered HTML (`att_html`). |
| 10 | `GET /v1/employees/expense-claim-report/{id}` | [ExpenseClaimStatus.tsx:33](../src/pages/ExpenseClaimStatus.tsx#L33) | `/expense/claim-status` | |
| 11 | `GET /v1/employees/vehicle-information-report/{id}` | [VehicleInformationV2.tsx:76](../src/pages/v2/VehicleInformationV2.tsx#L76) | `/payroll/vehicle-information` | |
| 12 | `GET /v1/employees/leave-balance` | [LeaveBalances.tsx:26](../src/pages/LeaveBalances.tsx#L26) | `/leave-balances` | Queried as-on today. |
| 13 | `GET /v1/employees/payslip` | [EmployeePaySlip.tsx](../src/pages/payroll/EmployeePaySlip.tsx) | `/payroll-reports/pay-slip` | **Newly wired** — was static mock data. Returns HTML. Period picker defaults to the context pay period. |
| 14 | `GET /v1/employees/current-shift` | [StandardHours.tsx:76](../src/pages/StandardHours.tsx#L76) | `/time-attendance/standard-hours` | Needs `num_employeemainid` (undocumented but required). |
| 15 | `GET /v1/employees/slab-details` | [SlabDetails.tsx:35](../src/pages/payroll/SlabDetails.tsx#L35) | `/payroll-reports/slab-details` | Returns HTML. Country/report/date are page-driven. |
| 16 | `GET /v1/employees/salary-variance` | [SalaryVariance.tsx](../src/pages/payroll/SalaryVariance.tsx) | `/payroll-reports/salary-variance` | **New page** — the service existed but nothing called it. |
| 17 | `GET /v1/employees/growth` | [MyProfile.tsx](../src/pages/MyProfile.tsx) | `/my-profile` | **New.** Drives the growth graph (was hardcoded). Requires `char_companycode` + `num_employeemainid`. |
| 18 | `GET /v1/employees/tasks` | [Dashboard.tsx](../src/pages/Dashboard.tsx) | `/dashboard` | **New.** Drives the To-Do card. |
| 19 | `GET /v1/employees/coworker-events` | [Dashboard.tsx](../src/pages/Dashboard.tsx) | `/dashboard` | **New.** Drives "Celebrate together". Requires `pbranchid`, `p_month_start_date`, `pmonth_end_date` — see naming note below. |
| 20 | `GET /v1/employees/profile` | [MyProfile.tsx](../src/pages/MyProfile.tsx) | `/my-profile` | **New.** Drives all profile fields. |
| 21 | `GET /v1/employees/dashboard-banner` | [Dashboard.tsx](../src/pages/Dashboard.tsx) | `/dashboard` | **New.** Drives the dismissible alert banner. |
| 22 | `GET /v1/payroll/it-computation` | [EmployeeITComputation.tsx:55](../src/pages/payroll/EmployeeITComputation.tsx#L55) | `/payroll-reports/it-computation` | Takes pay period, **not** company code. |
| 23 | `GET /v1/calendar/events` | [ActivityCalendar.tsx](../src/components/ActivityCalendar.tsx) | `/my-activity/calendar` | **New.** Dots on day cells + a list below. Refetches on month change. |
| 24 | `GET /v1/employees/display-cards` | [Dashboard.tsx](../src/pages/Dashboard.tsx) | `/dashboard` | **New.** Controls which dashboard cards render. See caveat below. |
| 25 | `GET /v1/employees/off-days` | [LeaveRequest.tsx](../src/pages/LeaveRequest.tsx) | `/leave-request` | **New.** Pick a from/to date range — holidays list below the form and are excluded from "No. of Days". |
| 26 | `GET /v1/employees/team-members` | [MyTeam.tsx](../src/pages/team/MyTeam.tsx) | `/team/my-team` | **New.** Username chips above the reporting-to table. |
| 27 | `GET /v1/employees/news` | [Dashboard.tsx](../src/pages/Dashboard.tsx) | `/dashboard` | **New.** Drives the ticker + notification panel. Rate limited to 60 req/min. |
| 43 | `GET /v1/employees/punch-in-out` | [Dashboard.tsx](../src/pages/Dashboard.tsx), [StandardHours.tsx](../src/pages/StandardHours.tsx) | `/dashboard`, `/time-attendance/standard-hours` | **New.** Recorded punch times for a date; sets which of the punch in / out buttons is enabled. Takes `attendance_date` (YYYY-MM-DD). |

Not wired to any page (no product surface for them yet), but available in the
service layer: `GET /ready/rmq`, `GET /v1/jobs/{id}`,
`POST /v1/jobs/test-pdf/{id}`, `GET /v1/employees/payslip/pdf` (backend returns
"Not implemented").

---

## Two things to confirm with the backend team

### 1. Response shapes for #17–#21 are guesses

The vendor supplied sample responses for display-cards, off-days, team-members
and news — those are typed exactly. **No sample was given for growth, tasks,
coworker-events, profile, or dashboard-banner.** Their interfaces in
[src/types/employee.ts](../src/types/employee.ts) mark every field optional and
accept several plausible column spellings (`empname` *or* `employee_name`,
`duedate` *or* `due_date`, and so on).

This means those five will render *something* whatever the real columns are, but
fields may show as `—` if the actual names aren't in the candidate list.

**To fix:** open `/diagnostics`, run rows 17–21, read the real JSON, then tighten
the interface and the normalizer. The normalizers are small and local:

- growth / profile → `toProfileView` and `toGrowthPoints` in [MyProfile.tsx](../src/pages/MyProfile.tsx)
- tasks / coworker-events / dashboard-banner → `toTodos`, `toPeople`, `toBanners` in [Dashboard.tsx](../src/pages/Dashboard.tsx)
- calendar events → `normalizeEvent` in [calendar.service.ts](../src/services/calendar.service.ts)

### 2. The `card_details` visibility rule is unspecified

The display-cards spec says `card_details` determines "whether the card should be
displayed or hidden according to agreed business rules" — but does not state the
rule. The sample returns values `2`, `92`, `2`, `2` with no explanation.

The rule currently applied is:

```
visible = card is present in the response AND card_details !== 0
```

If the response fails or is empty, **all cards stay visible** — a backend outage
degrades to the previous always-on behaviour rather than a blank dashboard.

Change only `isCardVisible` in [Dashboard.tsx](../src/pages/Dashboard.tsx) once
the real rule is confirmed. Card names are matched against `CARD_KEYS` in the
same file — those strings must match the backend's `card_name` values exactly
("Employee Leave Balance", "Attendance Reports", "Expense Claim", "YTD Report").

---

## Parameter names worth double-checking

- **`char_companycode` + `num_employeemainid`** — **confirmed by live 422s** to be
  required by `growth`, `tasks`, `profile` and `dashboard-banner`. Both come from
  Global Variables, so all four pages wait for that before calling. Typed once as
  `CompanyEmployeeParams` in [types/employee.ts](../src/types/employee.ts).
- **`GET /v1/employees/attendance-report`** — the manual lists only
  `num_branchid`, `reqyear_attendance_year`, `reqnum_attendance_month_number`,
  but the live API 422s on those alone. `char_companycode` and
  `num_employeemainid` are now sent as well, matching the pattern above. This is
  **inferred, not confirmed** — extra query params are ignored by the API, so
  sending them is harmless if only one is needed. If it still 422s, the response
  body names what is actually missing.
- **`GET /v1/employees/coworker-events`** — **confirmed by a live 422.** Requires
  `pbranchid`, `p_month_start_date`, `pmonth_end_date`. The naming is asymmetric:
  `p_month_start_date` has an underscore after the `p`, `pmonth_end_date` does
  not. This is what the API demands — do not normalize the spelling. The
  Dashboard sends the current calendar month.
- **`GET /v1/calendar/events`** — the docs say only "a specified date range"
  without naming the parameters. The code sends `from_date` / `to_date`,
  following the convention of `off-days`. If the API rejects this, the `422`
  response body names the expected fields under `detail[].loc` — visible in the
  diagnostics payload view. Fix in [src/types/calendar.ts](../src/types/calendar.ts).
- **`GET /v1/employees/payslip`** — requires `char_branch` (branch *name*).
  Global Variables does not document returning it, so the context falls back to
  an empty string. If the payslip 422s on this field, the backend needs to add
  `char_branch` to the Global Variables response.
- **`num_employeemainid`** — required by current-shift, salary-variance and
  off-days but absent from the documented Global Variables response. The context
  reads it opportunistically from the response, then falls back to a JWT claim.
  If it shows as `missing` on the diagnostics page, endpoints 14, 16 and 25 will
  stay blocked.

---

## Areas still on static data

These are unrelated to the 27 endpoints above — there is no API for them yet:

- Dashboard: net-pay hero + 6-month bar chart, attendance %, leave-type chips,
  the week strip / month heatmap, "fun facts", check-in/check-out buttons.
- [Analytics.tsx](../src/pages/Analytics.tsx), [MyActivity.tsx](../src/pages/MyActivity.tsx),
  [Assistant.tsx](../src/pages/Assistant.tsx), most `src/pages/v2/*` declaration
  and flexi-planner screens, and the payroll report pages other than payslip,
  YTD, IT computation, slab details and salary variance.
- All write operations (submitting a leave request, expense claim, resignation,
  regularization) — the published API surface is read-only.
