// Single source of truth for the logged-in employee's identity.
// Shown once in the top bar / profile menu — individual pages should not
// repeat the Employee ID / Name as on-screen fields. Replace with API data
// once the backend is connected.

export interface Employee {
  id: string
  name: string
}

export const CURRENT_EMPLOYEE: Employee = {
  id: 'VAGPG3001',
  name: 'Mahesh',
}

/** Up to two uppercase initials for avatar display, e.g. "Mahesh" -> "MA". */
export const employeeInitials = (name: string): string =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('') || 'U'
