// Session helpers derived from the JWT Bearer token.
//
// The login endpoint returns only an access token; the employee identity lives
// inside the JWT claims (reference §3.2: the token carries the Employee ID and
// Client Access Code). Almost every Employee/Payroll endpoint needs the
// employee id, so we decode it here rather than threading it through app state.
//
// Claim names are not specified by the reference manual, so we read the first
// matching key from a list of likely candidates. If your backend uses a
// different claim name, add it to the relevant candidate list below.
//
// CONFIRMED: the backend issues the employee id as the `employee_id` claim.
// The surrounding candidates are kept as a safety net for other environments.

import { getToken } from './token'

interface JwtClaims {
  [key: string]: unknown
}

const EMPLOYEE_ID_CLAIMS = [
  'char_employeeid',
  'employee_id',
  'employeeid',
  'emp_id',
  'empid',
  'sub',
]

const ACCESS_CODE_CLAIMS = [
  'access_code',
  'char_accesscode',
  'client_access_code',
  'accesscode',
  'aud',
]

// Internal employee identifier (EMPMAID) — distinct from the employee id above.
// The live API requires it as `num_employeemainid` on several endpoints. It is
// preferentially read from the Global Variables response (see EmployeeProvider);
// these claims are the fallback if the backend puts it in the token instead.
const EMPLOYEE_MAIN_ID_CLAIMS = [
  'num_employeemainid',
  'employee_main_id',
  'employeemainid',
  'empmaid',
  'main_id',
]

// Base64URL-decode + JSON-parse the JWT payload. Returns null on any malformed
// token so callers can treat it as "not logged in" rather than crashing.
export const decodeToken = (token = getToken()): JwtClaims | null => {
  if (!token) return null
  const payload = token.split('.')[1]
  if (!payload) return null
  try {
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/')
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=')
    const json = decodeURIComponent(
      atob(padded)
        .split('')
        .map((c) => '%' + c.charCodeAt(0).toString(16).padStart(2, '0'))
        .join('')
    )
    return JSON.parse(json) as JwtClaims
  } catch {
    return null
  }
}

const firstClaim = (claims: JwtClaims | null, keys: string[]): string | null => {
  if (!claims) return null
  for (const key of keys) {
    const value = claims[key]
    if (typeof value === 'string' && value.length > 0) return value
    if (typeof value === 'number') return String(value)
  }
  return null
}

// The authenticated employee's id, or null if unavailable.
export const getEmployeeId = (): string | null =>
  firstClaim(decodeToken(), EMPLOYEE_ID_CLAIMS)

// The authenticated client's access code, or null if unavailable.
export const getAccessCode = (): string | null =>
  firstClaim(decodeToken(), ACCESS_CODE_CLAIMS)

// The authenticated employee's internal main id (EMPMAID) as a number, or null.
// The API types it as an integer, so a non-numeric claim is treated as absent.
export const getEmployeeMainId = (): number | null => {
  const raw = firstClaim(decodeToken(), EMPLOYEE_MAIN_ID_CLAIMS)
  if (raw === null) return null
  const n = Number(raw)
  return Number.isFinite(n) ? n : null
}
