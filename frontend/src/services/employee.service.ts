import api from './api'
import { ENDPOINTS } from './endpoints'
import { unwrapMany, unwrapOne } from './envelope'
import type { DataEnvelope } from '../types/api'
import type {
  ReportingToEmployee,
  GlobalVariables,
  YtdReportParams,
  YtdReportItem,
  LeaveReportItem,
  AttendanceReportParams,
  AttendanceReportItem,
  ExpenseClaimItem,
  VehicleInfoItem,
  LeaveBalanceParams,
  LeaveBalanceItem,
  PayslipParams,
  PayslipRow,
  CurrentShiftParams,
  CurrentShiftItem,
  SlabDetailsParams,
  SlabDetailsItem,
  SalaryVarianceParams,
  SalaryVarianceItem,
  CompanyEmployeeParams,
  GrowthParams,
  GrowthItem,
  TaskItem,
  CoworkerEventsParams,
  CoworkerEventItem,
  ProfileItem,
  DashboardBannerItem,
  DisplayCardsParams,
  DisplayCardItem,
  OffDaysParams,
  OffDayItem,
  NpsDeclarationItem,
  VpfDeclarationItem,
  TeamMemberItem,
  NewsItem,
  HomePageConfigItem,
  MenuListItem,
  PayrollSummaryParams,
  PayrollSummaryItem,
  ResignationItem,
  RequestMasterChangeItem,
  ProfileImageParams,
  ProfileImageItem,
  DeclareTaxParams,
  DeclareTaxResponse,
  MyInvestmentDeclarationsParams,
  MyInvestmentDeclarationItem,
} from '../types/employee'

// Employee APIs (reference Chapter 6). Every call requires a valid JWT, which
// the Axios interceptor attaches automatically (see api.ts). Each function
// unwraps the `{ data }` envelope and returns the inner array so callers get
// clean values. `reporting-to` is the one endpoint that returns a bare array.

export const employeeService = {
  // §6.1
  reportingTo: async (employeeId: string): Promise<ReportingToEmployee[]> => {
    const { data } = await api.get<ReportingToEmployee[]>(
      ENDPOINTS.employees.reportingTo(employeeId)
    )
    return data
  },

  // §6.2 — employee context (company code, branch, pay periods, financial year).
  globalVariables: async (employeeId: string): Promise<GlobalVariables | null> => {
    const { data } = await api.get<DataEnvelope<GlobalVariables>>(
      ENDPOINTS.employees.globalVariables(employeeId)
    )
    return data.data[0] ?? null
  },

  // §6.3
  ytdReport: async (params: YtdReportParams): Promise<YtdReportItem[]> => {
    const { data } = await api.get<DataEnvelope<YtdReportItem>>(
      ENDPOINTS.employees.ytdReport,
      { params }
    )
    return data.data
  },

  // §6.4
  leaveReport: async (employeeId: string): Promise<LeaveReportItem[]> => {
    const { data } = await api.get<DataEnvelope<LeaveReportItem>>(
      ENDPOINTS.employees.leaveReport(employeeId)
    )
    return data.data
  },

  // §6.5
  subordinateLeaveReport: async (employeeId: string): Promise<LeaveReportItem[]> => {
    const { data } = await api.get<DataEnvelope<LeaveReportItem>>(
      ENDPOINTS.employees.subordinateLeaveReport(employeeId)
    )
    return data.data
  },

  // §6.6 — returns a pre-rendered HTML calendar.
  attendanceReport: async (
    params: AttendanceReportParams
  ): Promise<AttendanceReportItem[]> => {
    const { data } = await api.get<DataEnvelope<AttendanceReportItem>>(
      ENDPOINTS.employees.attendanceReport,
      { params }
    )
    return data.data
  },

  // §6.7
  expenseClaimReport: async (employeeId: string): Promise<ExpenseClaimItem[]> => {
    const { data } = await api.get<DataEnvelope<ExpenseClaimItem>>(
      ENDPOINTS.employees.expenseClaimReport(employeeId)
    )
    return data.data
  },

  // §6.8
  vehicleInformationReport: async (
    employeeId: string
  ): Promise<VehicleInfoItem[]> => {
    const { data } = await api.get<DataEnvelope<VehicleInfoItem>>(
      ENDPOINTS.employees.vehicleInformationReport(employeeId)
    )
    return data.data
  },

  // §6.9
  leaveBalance: async (params: LeaveBalanceParams): Promise<LeaveBalanceItem[]> => {
    const { data } = await api.get<DataEnvelope<LeaveBalanceItem>>(
      ENDPOINTS.employees.leaveBalance,
      { params }
    )
    return data.data
  },

  // §6.10 — earnings and deductions for one pay period. Each row pairs an
  // earning with a deduction by position; splitPayslipRows separates them.
  payslip: async (params: PayslipParams): Promise<PayslipRow[]> => {
    const { data } = await api.get<unknown>(ENDPOINTS.employees.payslip, {
      params,
    })
    return unwrapMany<PayslipRow>(data)
  },

  // §6.11
  currentShift: async (params: CurrentShiftParams): Promise<string | null> => {
    const { data } = await api.get<DataEnvelope<CurrentShiftItem>>(
      ENDPOINTS.employees.currentShift,
      { params }
    )
    return data.data[0]?.shift_code ?? null
  },

  // §6.12 — returns slab configuration as an HTML string.
  slabDetails: async (params: SlabDetailsParams): Promise<string | null> => {
    const { data } = await api.get<DataEnvelope<SlabDetailsItem>>(
      ENDPOINTS.employees.slabDetails,
      { params }
    )
    return data.data[0]?.get_slab_html_mk ?? null
  },

  // §6.13
  salaryVariance: async (
    params: SalaryVarianceParams
  ): Promise<SalaryVarianceItem[]> => {
    const { data } = await api.get<DataEnvelope<SalaryVarianceItem>>(
      ENDPOINTS.employees.salaryVariance,
      { params }
    )
    return data.data
  },

  // ───────────────────────────────────────────────────────────────────────────
  // Endpoints added after the v2.0 manual. All follow the same `{ data: [...] }`
  // envelope. Response shapes for growth/tasks/coworker-events/profile/
  // dashboard-banner are unconfirmed — see the note in types/employee.ts.
  // ───────────────────────────────────────────────────────────────────────────

  // Salary growth history. Both params are required — confirmed by a live 422.
  growth: async (params: GrowthParams): Promise<GrowthItem[]> => {
    const { data } = await api.get<unknown>(ENDPOINTS.employees.growth, {
      params,
    })
    return unwrapMany<GrowthItem>(data)
  },

  // Workflow tasks / to-do list.
  tasks: async (params: CompanyEmployeeParams): Promise<TaskItem[]> => {
    const { data } = await api.get<unknown>(ENDPOINTS.employees.tasks, { params })
    return unwrapMany<TaskItem>(data)
  },

  // Coworkers' birthdays and work anniversaries within a month window.
  // All three params are required — see CoworkerEventsParams for the naming
  // quirk between p_month_start_date and pmonth_end_date.
  coworkerEvents: async (
    params: CoworkerEventsParams
  ): Promise<CoworkerEventItem[]> => {
    const { data } = await api.get<unknown>(ENDPOINTS.employees.coworkerEvents, {
      params,
    })
    return unwrapMany<CoworkerEventItem>(data)
  },

  // Detailed profile of the authenticated employee. Returns a single record.
  profile: async (
    params: CompanyEmployeeParams
  ): Promise<ProfileItem | null> => {
    const { data } = await api.get<unknown>(ENDPOINTS.employees.profile, {
      params,
    })
    return unwrapOne<ProfileItem>(data)
  },

  // Dashboard banners / promo cards.
  dashboardBanner: async (
    params: CompanyEmployeeParams
  ): Promise<DashboardBannerItem[]> => {
    const { data } = await api.get<unknown>(ENDPOINTS.employees.dashboardBanner, {
      params,
    })
    return unwrapMany<DashboardBannerItem>(data)
  },

  // Which dashboard cards to render, in `seq_no` order. The employee id comes
  // from the JWT; company code and branch id must be supplied by the caller.
  displayCards: async (
    params: DisplayCardsParams
  ): Promise<DisplayCardItem[]> => {
    const { data } = await api.get<unknown>(ENDPOINTS.employees.displayCards, {
      params,
    })
    // Honour the backend's ordering even if the payload arrives unsorted.
    return unwrapMany<DisplayCardItem>(data).sort(
      (a, b) => Number(a.seq_no) - Number(b.seq_no)
    )
  },

  // Holidays / off-days inside a date range.
  offDays: async (params: OffDaysParams): Promise<OffDayItem[]> => {
    const { data } = await api.get<unknown>(ENDPOINTS.employees.offDays, {
      params,
    })
    return unwrapMany<OffDayItem>(data)
  },

  // NPS declarations for the authenticated employee (JWT-identified, no params).
  npsDeclaration: async (): Promise<NpsDeclarationItem[]> => {
    const { data } = await api.get<unknown>(ENDPOINTS.employees.npsDeclaration)
    return unwrapMany<NpsDeclarationItem>(data)
  },

  // VPF declarations for the authenticated employee (JWT-identified, no params).
  vpfDeclaration: async (): Promise<VpfDeclarationItem[]> => {
    const { data } = await api.get<unknown>(ENDPOINTS.employees.vpfDeclaration)
    return unwrapMany<VpfDeclarationItem>(data)
  },

  // The authenticated employee plus usernames of all direct reports.
  teamMembers: async (): Promise<TeamMemberItem[]> => {
    const { data } = await api.get<DataEnvelope<TeamMemberItem>>(
      ENDPOINTS.employees.teamMembers
    )
    return data.data
  },

  // Active ESS news items. Rate limited to 60 req/min.
  news: async (): Promise<NewsItem[]> => {
    const { data } = await api.get<DataEnvelope<NewsItem>>(
      ENDPOINTS.employees.news
    )
    return data.data
  },

  // Dynamic home page configuration (JWT-identified, no params). One row per
  // card; the UI preferences repeat on every row.
  homePageConfig: async (): Promise<HomePageConfigItem[]> => {
    const { data } = await api.get<unknown>(ENDPOINTS.employees.homePageConfig)
    return unwrapMany<HomePageConfigItem>(data)
  },

  // Dynamic menu list — screens the authenticated user may reach, based on
  // their assigned responsibilities (JWT-identified, no params).
  menuList: async (): Promise<MenuListItem[]> => {
    const { data } = await api.get<unknown>(ENDPOINTS.employees.menuList)
    return unwrapMany<MenuListItem>(data)
  },

  // Resignation dashboard (JWT-identified, no params).
  resignation: async (): Promise<ResignationItem[]> => {
    const { data } = await api.get<unknown>(ENDPOINTS.employees.resignation)
    return unwrapMany<ResignationItem>(data)
  },

  // Master-change requests raised by the employee (JWT-identified, no params).
  requestMasterChanges: async (): Promise<RequestMasterChangeItem[]> => {
    const { data } = await api.get<unknown>(
      ENDPOINTS.employees.requestMasterChanges
    )
    return unwrapMany<RequestMasterChangeItem>(data)
  },

  // Payroll summary for a financial year — one row per pay period. Feeds the
  // Pay Slip page's table; `payslip` above returns the earnings/deductions
  // detail for a single period. Note the short parameter names — see
  // PayrollSummaryParams.
  payrollSummary: async (
    params: PayrollSummaryParams
  ): Promise<PayrollSummaryItem[]> => {
    const { data } = await api.get<unknown>(ENDPOINTS.employees.payrollSummary, {
      params,
    })
    return unwrapMany<PayrollSummaryItem>(data)
  },

  // Profile picture for one employee. Returns null while the file server is
  // offline (backend currently 5xxs — see release notes). Otherwise resolves
  // to a data-URL the caller can drop into <img src>.
  profileImage: async (
    params: ProfileImageParams
  ): Promise<string | null> => {
    const { data } = await api.get<unknown>(ENDPOINTS.employees.profileImage, {
      params,
    })
    const row = unwrapOne<ProfileImageItem>(data)
    if (!row) return null
    // Prefer an already-formed URL, otherwise build one from base64 + mime.
    if (typeof row.image_url === 'string' && row.image_url.length > 0) {
      return row.image_url
    }
    if (typeof row.image_base64 === 'string' && row.image_base64.length > 0) {
      const mime = row.mime_type ?? 'image/jpeg'
      return `data:${mime};base64,${row.image_base64}`
    }
    return null
  },

  // Tax & investment declarations — section-grouped detail for the given
  // employee/pay-period. Returns the raw response object; the caller shapes
  // it into UI-friendly buckets (sections → particulars → declared amounts).
  declareTax: async (
    params: DeclareTaxParams
  ): Promise<DeclareTaxResponse | null> => {
    const { data } = await api.get<unknown>(ENDPOINTS.employees.declareTax, {
      params,
    })
    // Response wrapper is not fully finalised — accept `{ data: [row] }`
    // (existing envelope), `{ data: row }`, or a bare object.
    if (data && typeof data === 'object') {
      const asAny = data as { data?: unknown }
      if (Array.isArray(asAny.data)) {
        return (asAny.data[0] as DeclareTaxResponse) ?? null
      }
      if (asAny.data && typeof asAny.data === 'object') {
        return asAny.data as DeclareTaxResponse
      }
      return data as DeclareTaxResponse
    }
    return null
  },

  // Investment declarations the employee has submitted for a financial year.
  myInvestmentDeclarations: async (
    params: MyInvestmentDeclarationsParams
  ): Promise<MyInvestmentDeclarationItem[]> => {
    const { data } = await api.get<unknown>(
      ENDPOINTS.employees.myInvestmentDeclarations,
      { params }
    )
    return unwrapMany<MyInvestmentDeclarationItem>(data)
  },
}
