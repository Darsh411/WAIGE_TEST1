import { createContext, useContext } from 'react'
import type { GlobalVariables } from '../types/employee'

// Shared employee session context. Populated once after login by fetching the
// Global Variables endpoint (reference §6.2), then consumed by every page that
// needs the employee id, company code, branch id, pay period or financial year
// as request parameters.

export interface EmployeeContextValue {
  employeeId: string | null
  /** Logged-in employee's display name, from the profile endpoint. */
  employeeName: string | null
  /** Internal employee identifier (EMPMAID) — required by current-shift and
   *  salary-variance as `num_employeemainid`. */
  employeeMainId: number | null
  companyCode: string | null
  /** Numeric company id, required by current-ctc and flex-breakup. Global
   *  Variables is not documented as returning it, so this is null until it
   *  does — screens that need it must gate their request on it rather than
   *  send a guess. */
  companyId: number | null
  branchId: number | null
  /** Branch name — required by the payslip endpoint as `char_branch`. */
  branchName: string | null
  payPeriod: string | null // reqmonthyear_payperiod
  sPayPeriod: string | null // reqmonthyear_spayperiod
  financialYear: string | null // reqyearyear_finanacialyearcode
  globals: GlobalVariables | null
  loading: boolean
  error: string | null
  reload: () => void
}

export const EmployeeContext = createContext<EmployeeContextValue | null>(null)

export const useEmployee = (): EmployeeContextValue => {
  const ctx = useContext(EmployeeContext)
  if (!ctx) {
    throw new Error('useEmployee must be used within an EmployeeProvider')
  }
  return ctx
}
