import { describe, it, expect } from 'vitest'
import { ENDPOINTS } from './endpoints'

// endpoints.ts is the central path registry. The dynamic builders must URL-encode
// their id segments so ids containing slashes or spaces can't break the path or
// escape into a different route.

describe('ENDPOINTS static paths', () => {
  it('exposes the expected auth and collection paths', () => {
    expect(ENDPOINTS.auth.login).toBe('/v1/auth/login')
    expect(ENDPOINTS.employees.ytdReport).toBe('/v1/employees/ytd-report')
    expect(ENDPOINTS.employees.leaveBalance).toBe('/v1/employees/leave-balance')
    expect(ENDPOINTS.employees.payslip).toBe('/v1/employees/payslip')
    expect(ENDPOINTS.employees.currentShift).toBe('/v1/employees/current-shift')
    expect(ENDPOINTS.employees.slabDetails).toBe('/v1/employees/slab-details')
    expect(ENDPOINTS.employees.salaryVariance).toBe('/v1/employees/salary-variance')
    expect(ENDPOINTS.payroll.itComputation).toBe('/v1/payroll/it-computation')
  })

  it('exposes the endpoints added after the v2.0 manual', () => {
    expect(ENDPOINTS.employees.growth).toBe('/v1/employees/growth')
    expect(ENDPOINTS.employees.tasks).toBe('/v1/employees/tasks')
    expect(ENDPOINTS.employees.coworkerEvents).toBe('/v1/employees/coworker-events')
    expect(ENDPOINTS.employees.profile).toBe('/v1/employees/profile')
    expect(ENDPOINTS.employees.dashboardBanner).toBe('/v1/employees/dashboard-banner')
    expect(ENDPOINTS.employees.displayCards).toBe('/v1/employees/display-cards')
    expect(ENDPOINTS.employees.offDays).toBe('/v1/employees/off-days')
    expect(ENDPOINTS.employees.teamMembers).toBe('/v1/employees/team-members')
    expect(ENDPOINTS.employees.news).toBe('/v1/employees/news')
    expect(ENDPOINTS.employees.homePageConfig).toBe(
      '/v1/employees/home-page-config'
    )
    expect(ENDPOINTS.employees.menuList).toBe('/v1/employees/menu-list')
    expect(ENDPOINTS.employees.payrollSummary).toBe(
      '/v1/employees/payroll-summary'
    )
    expect(ENDPOINTS.employees.resignation).toBe('/v1/employees/resignation')
    expect(ENDPOINTS.employees.requestMasterChanges).toBe(
      '/v1/employees/request-master-changes'
    )
    expect(ENDPOINTS.employees.myInvestmentDeclarations).toBe(
      '/v1/employees/my-investment-declarations'
    )
    expect(ENDPOINTS.calendar.events).toBe('/v1/calendar/events')
  })

  it('exposes health paths at the domain root (no /v1 prefix)', () => {
    expect(ENDPOINTS.health.health).toBe('/health')
    expect(ENDPOINTS.health.ready).toBe('/ready')
    expect(ENDPOINTS.health.readyRmq).toBe('/ready/rmq')
  })
})

describe('ENDPOINTS dynamic builders', () => {
  it('builds employee-scoped paths with the id interpolated', () => {
    expect(ENDPOINTS.employees.reportingTo('EMP001')).toBe(
      '/v1/employees/reporting-to/EMP001'
    )
    expect(ENDPOINTS.employees.globalVariables('EMP001')).toBe(
      '/v1/employees/global-variables/EMP001'
    )
    expect(ENDPOINTS.employees.leaveReport('EMP001')).toBe(
      '/v1/employees/leave-report/EMP001'
    )
    expect(ENDPOINTS.employees.subordinateLeaveReport('EMP001')).toBe(
      '/v1/employees/subordinate-leave-report/EMP001'
    )
    expect(ENDPOINTS.employees.expenseClaimReport('EMP001')).toBe(
      '/v1/employees/expense-claim-report/EMP001'
    )
    expect(ENDPOINTS.employees.vehicleInformationReport('EMP001')).toBe(
      '/v1/employees/vehicle-information-report/EMP001'
    )
  })

  it('builds job paths with the id interpolated', () => {
    expect(ENDPOINTS.jobs.status('job-42')).toBe('/v1/jobs/job-42')
    expect(ENDPOINTS.jobs.queuePayslipPdf('EMP001')).toBe(
      '/v1/jobs/test-pdf/EMP001'
    )
  })

  it('URL-encodes ids that contain unsafe characters', () => {
    expect(ENDPOINTS.employees.reportingTo('a/b c')).toBe(
      '/v1/employees/reporting-to/a%2Fb%20c'
    )
    expect(ENDPOINTS.jobs.status('a b/c')).toBe('/v1/jobs/a%20b%2Fc')
  })
})
