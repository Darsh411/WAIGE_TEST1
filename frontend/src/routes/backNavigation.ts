// Where the back control goes, per screen.
//
// Not `navigate(-1)`: browser history accumulates every screen visited, so
// stepping back walks the whole trail — sidebar hop after sidebar hop — instead
// of moving up the app. Back is a hierarchy control here, not a history one, so
// it always lands somewhere predictable no matter how the user arrived.
//
//   main page of a module  →  home
//   subscreen              →  that module's main page
//
// "Subscreen" means a page reached *from* another page rather than from the
// nav — the investment declaration form, the proof submission form. Everything
// reachable from the sidebar is a main page and goes home.

export const HOME_PATH = '/dashboard'

/** Subscreen → the module main page it belongs to. */
export const SUBSCREEN_PARENTS: Readonly<Record<string, string>> = {
  '/payroll/declare-investments': '/payroll/investment-declarations',
  '/payroll/actual-proof-form': '/payroll/actual-proof',
  // Reached from the Regularize button on each attendance page.
  '/online-attendance/regularization': '/online-attendance',
  '/time-attendance/regularization': '/time-attendance/standard-hours',
  // My Team is hidden from the sidebar, so its list page is the module root.
  '/team/leave-requests': '/team/my-team',
}

/** Trailing slashes and casing must not decide where back goes. */
const normalise = (pathname: string): string => {
  const trimmed = pathname.replace(/\/+$/, '').toLowerCase()
  return trimmed === '' ? '/' : trimmed
}

/** The path the back control should navigate to from `pathname`. */
export const backTargetFor = (pathname: string): string =>
  SUBSCREEN_PARENTS[normalise(pathname)] ?? HOME_PATH

/** Back is pointless on the screen it would navigate to. */
export const showBackFrom = (pathname: string): boolean =>
  normalise(pathname) !== HOME_PATH
