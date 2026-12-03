
// Central registry of API paths, relative to the Axios baseURL
// (VITE_API_BASE_URL, default http://localhost:3000/api).
//
// Add your feature's paths here rather than hardcoding strings inside service
// files. Keeps the API surface discoverable in one place.
//
// Paths mirror the "PayAzzure Read Only API" reference manual (v2.0). The
// baseURL already includes the `/api` prefix, so paths here start at `/v1/...`.
// Health endpoints live at the domain root (outside `/api`) — see
// health.service.ts, which strips the `/api` suffix for those calls.

export const ENDPOINTS = {
  auth: {
    login: '/v1/auth/login',
  },
  employees: {
    // Reporting hierarchy — employees reporting to {employeeId}.
    reportingTo: (employeeId: string) =>
      `/v1/employees/reporting-to/${encodeURIComponent(employeeId)}`,
    // Employee context (company code, branch id, pay periods, financial year).
    globalVariables: (employeeId: string) =>
      `/v1/employees/global-variables/${encodeURIComponent(employeeId)}`,
    ytdReport: '/v1/employees/ytd-report',
    leaveReport: (employeeId: string) =>
      `/v1/employees/leave-report/${encodeURIComponent(employeeId)}`,
    subordinateLeaveReport: (employeeId: string) =>
      `/v1/employees/subordinate-leave-report/${encodeURIComponent(employeeId)}`,
    attendanceReport: '/v1/employees/attendance-report',
    expenseClaimReport: (employeeId: string) =>
      `/v1/employees/expense-claim-report/${encodeURIComponent(employeeId)}`,
    vehicleInformationReport: (employeeId: string) =>
      `/v1/employees/vehicle-information-report/${encodeURIComponent(employeeId)}`,
    leaveBalance: '/v1/employees/leave-balance',
    payslip: '/v1/employees/payslip',
    currentShift: '/v1/employees/current-shift',
    // The authenticated employee's punch-in / punch-out for one date.
    punchInOut: '/v1/employees/punch-in-out',
    slabDetails: '/v1/employees/slab-details',
    salaryVariance: '/v1/employees/salary-variance',
    // Salary growth history for the authenticated employee.
    growth: '/v1/employees/growth',
    // Workflow tasks / to-do list assigned to the authenticated employee.
    tasks: '/v1/employees/tasks',
    // Coworkers' birthdays and work anniversaries.
    coworkerEvents: '/v1/employees/coworker-events',
    // Detailed profile of the authenticated employee.
    profile: '/v1/employees/profile',
    // Dashboard banners / promo cards.
    dashboardBanner: '/v1/employees/dashboard-banner',
    // Which dashboard cards to render, and in what order.
    displayCards: '/v1/employees/display-cards',
    // Holidays / off-days falling inside a date range.
    offDays: '/v1/employees/off-days',
    // NPS (National Pension System) declarations for the authenticated employee.
    npsDeclaration: '/v1/employees/nps-declaration',
    // VPF (Voluntary Provident Fund) declarations for the authenticated employee.
    vpfDeclaration: '/v1/employees/vpf-declaration',
    // The authenticated employee plus usernames of direct reports.
    teamMembers: '/v1/employees/team-members',
    // Active ESS news items.
    news: '/v1/employees/news',
    // Home page configuration — per-card visibility plus employee-level UI
    // preferences (font, colour, night mode, text size, chatbot, number and
    // date formats).
    homePageConfig: '/v1/employees/home-page-config',
    // Screens/modules the authenticated user may reach, per responsibility.
    menuList: '/v1/employees/menu-list',
    // Payroll summary — one row per pay period for a financial year. The
    // yearly counterpart to `payslip`, which details a single period.
    payrollSummary: '/v1/employees/payroll-summary',
    // Resignation dashboard for the authenticated employee.
    resignation: '/v1/employees/resignation',
    // Master-change requests raised by the authenticated employee.
    requestMasterChanges: '/v1/employees/request-master-changes',
    // Reserved for future implementation (currently returns "Not implemented").
    payslipPdf: '/v1/employees/payslip/pdf',
    // Profile picture for one employee (image URL/base64). The file server is
    // currently offline; the endpoint returns the shape documented in the API
    // manual once that comes back up.
    profileImage: '/v1/employees/profile-image',
    // Tax & investment declarations grouped by section (80C, Other Income, …)
    // for the employee/pay-period combination.
    declareTax: '/v1/employees/declare-tax',
    // Declarations the employee has already submitted for a financial year —
    // the listing counterpart to `declareTax`.
    myInvestmentDeclarations: '/v1/employees/my-investment-declarations',
  },
  // The form (write) API. One generic set of endpoints serves every screen
  // that submits — the struct name in the body (`esssh`, `expcl`, …) selects
  // which form, so there is no path per screen. Unlike the read endpoints
  // these are all POST, including the two that only read.
  forms: {
    // A blank /execute body for a form.
    template: '/v1/template',
    // Field definitions: captions, types, required flags, option flags.
    describe: '/v1/describe',
    // Validate + insert (recordid '0') or update (a real primary key).
    execute: '/v1/execute',
    // Valid values for one field, narrowed by the fields it depends on.
    lookup: '/v1/lookup',
    // Remove a record by its primary key.
    delete: '/v1/delete',
  },
  payroll: {
    itComputation: '/v1/payroll/it-computation',
    // Payroll analytics: pay info + pay periods for one employee.
    analyticsPayInfo: '/v1/payroll/analytics/pay-info-details',
    // Current CTC as structured JSON (the older screen rendered it statically).
    currentCtc: '/v1/payroll/current-ctc',
    // Flexible benefit and CTC breakup.
    flexBreakup: '/v1/payroll/flex-breakup',
  },
  calendar: {
    events: '/v1/calendar/events',
  },
  jobs: {
    status: (jobId: string) => `/v1/jobs/${encodeURIComponent(jobId)}`,
    queuePayslipPdf: (employeeId: string) =>
      `/v1/jobs/test-pdf/${encodeURIComponent(employeeId)}`,
  },
  // Served at the domain root, NOT under `/api`.
  health: {
    health: '/health',
    ready: '/ready',
    readyRmq: '/ready/rmq',
  },
  // Served by our assistant backend (VITE_ASSISTANT_API_URL), whose routes
  // live under the `/agent` base path — not the data API.
  assistant: {
    chat: '/agent/v1/assistant/chat',
    // Stored conversation threads (last 10 per employee).
    conversations: '/agent/v1/assistant/conversations',
    conversation: (id: string) =>
      `/agent/v1/assistant/conversations/${encodeURIComponent(id)}`,
  },
  // employees: {
  //   currentShift: '/v1/employees/current-shift',
  // },
} as const
