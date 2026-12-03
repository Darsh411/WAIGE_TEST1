import { describe, it, expect } from 'vitest'
import { backTargetFor, showBackFrom, HOME_PATH } from './backNavigation'

describe('backTargetFor', () => {
  it('sends every main page home, however deep its path is', () => {
    expect(backTargetFor('/leave-request')).toBe(HOME_PATH)
    expect(backTargetFor('/payroll/vpf-declarations')).toBe(HOME_PATH)
    expect(backTargetFor('/payroll-reports/ytd-report')).toBe(HOME_PATH)
    expect(backTargetFor('/time-attendance/standard-hours')).toBe(HOME_PATH)
    expect(backTargetFor('/my-profile')).toBe(HOME_PATH)
  })

  it("sends a subscreen to its own module's main page", () => {
    expect(backTargetFor('/payroll/declare-investments')).toBe(
      '/payroll/investment-declarations'
    )
    expect(backTargetFor('/payroll/actual-proof-form')).toBe('/payroll/actual-proof')
    expect(backTargetFor('/team/leave-requests')).toBe('/team/my-team')
  })

  it('sends each regularization page back to the attendance page it came from', () => {
    expect(backTargetFor('/online-attendance/regularization')).toBe('/online-attendance')
    expect(backTargetFor('/time-attendance/regularization')).toBe(
      '/time-attendance/standard-hours'
    )
  })

  it('is unaffected by trailing slashes or casing', () => {
    expect(backTargetFor('/payroll/actual-proof-form/')).toBe('/payroll/actual-proof')
    expect(backTargetFor('/Payroll/Actual-Proof-Form')).toBe('/payroll/actual-proof')
  })

  it('falls back to home for an unknown path', () => {
    expect(backTargetFor('/nothing/here')).toBe(HOME_PATH)
  })
})

describe('showBackFrom', () => {
  it('hides the control on home, shows it everywhere else', () => {
    expect(showBackFrom(HOME_PATH)).toBe(false)
    expect(showBackFrom('/dashboard/')).toBe(false)
    expect(showBackFrom('/leave-request')).toBe(true)
  })
})
