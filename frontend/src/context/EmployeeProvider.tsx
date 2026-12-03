import { useMemo, type ReactNode } from 'react'
import { employeeService } from '../services/employee.service'
import { getEmployeeId, getEmployeeMainId } from '../services/session'
import { useApiResource } from '../hooks/useApiResource'
import { EmployeeContext, type EmployeeContextValue } from './employee-context'
import type { ProfileItem } from '../types/employee'

// Bootstraps the employee session. The employee id comes from the JWT (§3.2);
// the rest of the context (company code, branch, pay periods, financial year)
// comes from the Global Variables endpoint (§6.2). Wrap the authenticated app
// with this so pages can read shared request params from useEmployee().

const normKey = (k: string): string => k.toLowerCase().replace(/[^a-z0-9]/g, '')

// Columns that contain "name" but are NOT the person's name.
const NON_PERSON_NAME =
  /(company|branch|dept|department|grade|desig|design|cost|user|login|file|report|status|type|city|state|country|bank|scheme|shift|holder|account|reimburse|manager|reporting|father|husband|visa|qualif|format|salut|region|division)/

// The logged-in employee's display name, whatever the profile column is called
// (`First Name`, `empname`, `Full Name`, …). Prefer an exact person-name column,
// then fall back to any *name* column that isn't one of the many non-person ones.
const pickEmployeeName = (row: ProfileItem | null): string | null => {
  if (!row) return null
  const exact = new Set(['firstname', 'empname', 'employeename', 'fullname', 'name'])
  for (const [k, v] of Object.entries(row)) {
    if (exact.has(normKey(k)) && typeof v === 'string' && v.trim()) return v.trim()
  }
  for (const [k, v] of Object.entries(row)) {
    const nk = normKey(k)
    if (nk.includes('name') && !NON_PERSON_NAME.test(nk) && typeof v === 'string' && v.trim()) {
      return v.trim()
    }
  }
  return null
}

export function EmployeeProvider({ children }: { children: ReactNode }) {
  const employeeId = getEmployeeId()

  const { data, loading, error, reload } = useApiResource(
    () => employeeService.globalVariables(employeeId as string),
    [employeeId],
    Boolean(employeeId)
  )

  // EMPMAID: prefer Global Variables, fall back to a JWT claim. Undocumented in
  // the v2.0 manual but required by the live API on several endpoints.
  const companyCode = data?.char_companycode ?? null
  const employeeMainId = data?.num_employeemainid ?? getEmployeeMainId()

  // Fetch the profile once session params resolve, so the top bar can show the
  // actual logged-in employee's name/initials instead of a static placeholder.
  const { data: profile } = useApiResource<ProfileItem | null>(
    () =>
      employeeService.profile({
        char_companycode: companyCode as string,
        num_employeemainid: employeeMainId as number,
      }),
    [companyCode, employeeMainId],
    Boolean(companyCode) && employeeMainId !== null
  )

  const employeeName = pickEmployeeName(profile ?? null)

  const value = useMemo<EmployeeContextValue>(
    () => ({
      // Prefer the canonical id echoed back by the API; fall back to the token.
      employeeId: data?.char_employeeid ?? employeeId,
      employeeName,
      employeeMainId,
      companyCode,
      companyId: data?.num_companyid ?? null,
      branchId: data?.num_branchid ?? null,
      branchName: data?.char_branch ?? null,
      payPeriod: data?.reqmonthyear_payperiod ?? null,
      sPayPeriod: data?.reqmonthyear_spayperiod ?? null,
      financialYear: data?.reqyearyear_finanacialyearcode ?? null,
      globals: data,
      loading,
      error,
      reload,
    }),
    [data, employeeId, employeeName, employeeMainId, companyCode, loading, error, reload]
  )

  return (
    <EmployeeContext.Provider value={value}>{children}</EmployeeContext.Provider>
  )
}
