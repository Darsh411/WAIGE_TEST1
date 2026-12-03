/**
 * The single source of truth for the app's navigation tree.
 *
 * Lifted out of Sidebar.tsx so the sidebar and the global search box index the
 * same structure. Feedback: the search bar must reach every page — that only
 * stays true if adding a nav entry makes it searchable by construction, rather
 * than requiring a second list somebody has to remember to update.
 */
import { type ScreenAccess } from '../context/app-config-context'
import { type AppIconName } from '../components/AppIcon'


// `screen` lists the backend screen ids that map to a nav entry
// (GET /v1/employees/menu-list). Matching is case- and separator-insensitive
// and also tries the node's own id and label, so `LEAVE_REQUEST` resolves to
// id `leave-request` / label `Leave Request` without an explicit entry — only
// add `screen` where the backend id differs from both.
export type NavNode =
  | {
      id: string
      label: string
      icon: AppIconName
      path: string
      kind?: 'link'
      screen?: string[]
      /** Extra search terms not present in the label — users search for what
       *  they call a page, not what we titled it. Matched, never displayed. */
      keywords?: string
      /** Set from menu-list `read_only` — the screen opens in view-only mode. */
      readOnly?: boolean
      /**
       * Kept out of the sidebar but left in the tree, so global search still
       * reaches it. For pages that are only entered from a control on another
       * page — a "Declare…" form behind its own listing — where a second rail
       * entry is noise. Never a permission check: use `screen` for that.
       */
      railHidden?: boolean
    }
  | {
      id: string
      label: string
      icon: AppIconName
      children: NavNode[]
      kind: 'group'
      screen?: string[]
    }

export const NAV_ITEMS: NavNode[] = [
  { id: 'dashboard', label: 'Home', icon: 'home', path: '/dashboard', screen: ['HOME', 'HOME_PAGE', 'DASHBOARD'] },
  { id: 'analytics', label: 'Analytics', icon: 'bar-chart', path: '/analytics', screen: ['ANALYTICS'] },
  { id: 'activity', label: 'My Activity', icon: 'clipboard-check', path: '/my-activity', screen: ['MY_ACTIVITY'] },
  { id: 'activity-calendar', label: 'Calendar', icon: 'calendar-days', path: '/my-activity/calendar', screen: ['CALENDAR', 'ACTIVITY_CALENDAR'] },
  {
    id: 'payroll-txn',
    label: 'Payroll Transactions',
    icon: 'wallet',
    kind: 'group',
    children: [
      /* Flat links, not groups. Each of these used to be a group holding the
         listing page plus its declare/submit form, but the forms are now
         delisted (reached from a button on the listing), which left a group
         wrapping a single child — a level of nesting the reader had to open
         for nothing. The forms below stay in the tree so search still finds
         them; `railHidden` keeps them out of the rail. */
      { id: 'invest-decl', label: 'Investment Declarations', icon: 'file-edit', path: '/payroll/investment-declarations', screen: ['INVESTMENT_DECLARATION', 'INVEST_DECLARATION'] },
      { id: 'declare-investments', label: 'Declare Investments and Calculate Tax', icon: 'calculator', path: '/payroll/declare-investments', screen: ['DECLARE_INVESTMENTS', 'CALCULATE_TAX'], keywords: 'calculate tax computation regime 80c deduction savings', railHidden: true },

      { id: 'actual-proof', label: 'Declared Actual Proof Submissions', icon: 'file-check', path: '/payroll/actual-proof', screen: ['ACTUAL_PROOF', 'ACTUAL_PROOF_SUBMISSION'] },
      { id: 'actual-proof-form', label: 'Declare Actual Proof Submissions', icon: 'file-edit', path: '/payroll/actual-proof-form', screen: ['ACTUAL_PROOF_FORM', 'DECLARE_ACTUAL_PROOF'], keywords: 'submit proof upload receipt evidence', railHidden: true },
      { id: 'flexi-planner', label: 'Flexi Planner', icon: 'compass', path: '/payroll/flexi-planner', screen: ['FLEXI_PLANNER'] },
      { id: 'vpf-decl', label: 'VPF Declarations', icon: 'hand-coins', path: '/payroll/vpf-declarations', screen: ['VPF_DECLARATION'] },
      { id: 'nps-decl', label: 'NPS Declarations', icon: 'landmark',   path: '/payroll/nps-declarations', screen: ['NPS_DECLARATION'] },
      { id: 'vehicle-info', label: 'Vehicle Information Details', icon: 'car', path: '/payroll/vehicle-information', screen: ['VEHICLE_INFORMATION'] },
      { id: 'claim-reimb', label: 'Claim Reimbursement', icon: 'receipt', path: '/payroll/claim-reimbursement', screen: ['CLAIM_REIMBURSEMENT'] },
    ],
  },
  {
    id: 'payroll-reports',
    label: 'Payroll Reports',
    icon: 'layout-list',
    kind: 'group',
    children: [
      {
        id: 'standard-reports',
        label: 'Standard Reports',
        icon: 'file-bar-chart',
        kind: 'group',
        children: [
          { id: 'claim-history', label: 'Claim History', icon: 'clipboard-list', path: '/payroll-reports/claim-history', screen: ['CLAIM_HISTORY'] },
          { id: 'current-ctc', label: 'Current CTC', icon: 'wallet', path: '/payroll-reports/current-ctc', screen: ['CURRENT_CTC'] },
          { id: 'ctc-reports', label: 'CTC Reports', icon: 'file-bar-chart', path: '/payroll-reports/ctc-reports', screen: ['CTC_REPORT'] },
          { id: 'flexi-breakup', label: 'Flexi Breakup', icon: 'scale', path: '/payroll-reports/flexi-breakup', screen: ['FLEXI_BREAKUP'] },
        ],
      },
      { id: 'pay-slip', label: 'Pay Slip', icon: 'file', path: '/payroll-reports/pay-slip', screen: ['PAY_SLIP', 'PAYSLIP'] },
      { id: 'ytd-report', label: 'YTD Report', icon: 'trending-up', path: '/payroll-reports/ytd-report', screen: ['YTD_REPORT'] },
      { id: 'it-computation', label: 'IT Computation', icon: 'coins', path: '/payroll-reports/it-computation', screen: ['IT_COMPUTATION'] },
      // { id: 'slab-details', label: 'Slab Details', icon: 'layout-list', path: '/payroll-reports/slab-details', screen: ['SLAB_DETAILS'] },
      // { id: 'salary-variance', label: 'Salary Variance', icon: 'trending-up', path: '/payroll-reports/salary-variance', screen: ['SALARY_VARIANCE'] },
    ],
  },
   {
    id: 'leave',
    label: 'Leave',
    icon: 'plane-takeoff',
    kind: 'group',
    children: [
      { id: 'leave-request', label: 'Leave Request', icon: 'calendar-plus', path: '/leave-request', screen: ['LEAVE_REQUEST'] },
      { id: 'leave-balances', label: 'Leave Balances', icon: 'gauge', path: '/leave-balances', screen: ['LEAVE_BALANCE'] },
      { id: 'leave-details', label: 'Leave Details', icon: 'clipboard-list', path: '/leave-details', screen: ['LEAVE_DETAILS', 'LEAVE_REPORT'] },
    ],
  },
  // "Online Attendance" and "Online Time & Attendance" were two sibling groups
  // whose labels differed by two words and whose contents were the same idea —
  // mark attendance, then correct it. Feedback: one heading. The four leaves
  // keep their own paths and screen gates, so backend menu-list gating is
  // unchanged; only the grouping collapsed.
  {
    id: 'attendance',
    label: 'Attendance',
    icon: 'calendar-check',
    kind: 'group',
    // Deliberately no `screen` key. The old `online-attendance` group id
    // normalised onto the *leaf* screen ONLINE_ATTENDANCE, so hiding that one
    // page also hid the whole group — including Standard Hours, which the
    // backend had not hidden. With no key the group is governed only by
    // filterNav's rule that a group survives while any child does, which is
    // the behaviour the grouping is meant to express.
    // The regularization pages are reached from each attendance page's
    // Regularize button, so they are searchable but kept out of the rail.
    children: [
      { id: 'online-attendance-mark', label: 'Online Attendance', icon: 'fingerprint', path: '/online-attendance', screen: ['ONLINE_ATTENDANCE'] },
      { id: 'online-attendance-reg', label: 'Online Attendance Regularization', icon: 'calendar-clock', path: '/online-attendance/regularization', screen: ['ONLINE_ATTENDANCE_REGULARIZATION'], railHidden: true },
      {
        id: 'standard-hours',
        label: 'Attendance (Standard Hours)',
        icon: 'fingerprint',
        path: '/time-attendance/standard-hours',
        screen: ['STANDARD_HOURS'],
      },
      // {
      //   id: 'attendance-report',
      //   label: 'Attendance Report',
      //   icon: 'clipboard-list',
      //   path: '/time-attendance/attendance-report',
      //   screen: ['ATTENDANCE_REPORT'],
      // },
      {
        id: 'regularization',
        label: 'Attendance Regularization',
        icon: 'calendar-clock',
        path: '/time-attendance/regularization',
        screen: ['ATTENDANCE_REGULARIZATION'],
        railHidden: true,
      },
    ],
  },
  // My Team module hidden from the sidebar. Routes still exist in AppRoutes for
  // direct access — remove this comment block to restore the nav entry.
  {
    id: 'my-request',
    label: 'My Requests',
    icon: 'pencil',
    kind: 'group',
    children: [
      { id: 'request-master-changes', label: 'Request Master Changes', icon: 'user-cog', path: '/my-request/request-master-changes', screen: ['REQUEST_MASTER_CHANGES', 'MASTER_CHANGE_REQUEST'] },
      { id: 'shift-change-request', label: 'Shift Change Request', icon: 'repeat', path: '/my-request/shift-change-request', screen: ['SHIFT_CHANGE_REQUEST'] },
      { id: 'request-master-changes-listing', label: 'Request Master Changes Listing', icon: 'clipboard-list', path: '/my-request/request-master-changes-listing', screen: ['MASTER_CHANGE_LISTING', 'REQUEST_MASTER_CHANGES_LISTING'] },
      // Resignation sits at the bottom of the group — a rarely-used, weightier
      // action shouldn't lead the list.
      { id: 'apply-resignation', label: 'Resignation', icon: 'door-open', path: '/my-request/apply-resignation', screen: ['APPLY_RESIGNATION', 'RESIGNATION'] },
    ],
  },
  {
    id: 'expense-claim',
    label: 'Expense Claim Module',
    icon: 'briefcase',
    kind: 'group',
    children: [
      { id: 'expense-claim-request', label: 'Expense Claim Request', icon: 'receipt', path: '/expense/claim-request', screen: ['EXPENSE_CLAIM_REQUEST', 'EXPENSE_CLAIM'] },
      { id: 'expense-claim-status', label: 'Expense Claim Status', icon: 'clipboard-list', path: '/expense/claim-status', screen: ['EXPENSE_CLAIM_STATUS'] },
    ],
  },
  // Assistant is reachable via the floating chat bubble.
  // The API Diagnostics harness is intentionally NOT in the sidebar — dev tool only.
]

/* ─── Menu-list filtering ───
 *
 * GET /v1/employees/menu-list returns the screens the signed-in user may reach.
 * A nav entry is dropped when a matching row says `visibility !== 'T'`, and a
 * group disappears once every child under it is gone.
 *
 * Screens the response does not mention stay visible: the backend has only
 * published ids for part of the app so far, and a strict reading would empty
 * the sidebar. Flip STRICT_MENU to true once every screen has an id, and
 * unlisted entries will be hidden instead.
 */
const STRICT_MENU = false

export const filterNav = (
  nodes: NavNode[],
  screenAccess: (...keys: (string | undefined)[]) => ScreenAccess,
  hasMenu: boolean
): NavNode[] =>
  nodes.flatMap<NavNode>((node) => {
    // Delisted from the rail by our own choice, not by permissions. Only
    // filterNav honours it — flattenNav still indexes the node, so global
    // search reaches these pages.
    if (node.kind !== 'group' && node.railHidden) return []

    const access = screenAccess(...(node.screen ?? []), node.id, node.label)
    if (access.listed && !access.visible) return []
    if (STRICT_MENU && hasMenu && !access.listed && node.kind !== 'group') return []

    if (node.kind === 'group') {
      const children = filterNav(node.children, screenAccess, hasMenu)
      return children.length > 0 ? [{ ...node, children }] : []
    }
    return [access.readOnly ? { ...node, readOnly: true } : node]
  })

/* ─── Search index ─── */

/** A single reachable page, flattened out of the nav tree. */
export interface NavSearchEntry {
  id: string
  label: string
  icon: AppIconName
  path: string
  /** Ancestor group labels, outermost first — shown as a breadcrumb so
   *  "Regularization" is distinguishable from its Online Attendance twin. */
  trail: string[]
  /** Extra search terms that do not appear in the label. Users search for
   *  what they call a thing, not what we titled it. Matched, never shown. */
  keywords?: string
}

/** Flattens a (already access-filtered) nav tree into its leaf pages. */
const flattenTree = (
  nodes: NavNode[],
  trail: string[] = []
): NavSearchEntry[] =>
  nodes.flatMap((node) =>
    node.kind === 'group'
      ? flattenTree(node.children, [...trail, node.label])
      : [
          {
            id: node.id,
            label: node.label,
            icon: node.icon,
            path: node.path,
            trail,
            keywords: node.keywords,
          },
        ]
  )

/**
 * Pages that are reachable and worth finding, but deliberately absent from the
 * nav rail — usually because they are reached by a button on a parent page
 * rather than by browsing to them.
 *
 * Search covers more than the rail on purpose. A user who types "calculate
 * tax" wants that page; whether we gave it a rail entry is our concern, not
 * theirs.
 *
 * `parentPath` keeps menu-list access honest: the page is only searchable
 * while the rail entry it hangs off survived filtering, so hiding the parent
 * hides this too. `null` means it is always available (My Profile, Assistant
 * — reachable from the top bar, gated by nothing).
 *
 * `keywords` carries wording that is not in the label: the page a user calls
 * "calculate tax" is titled "Declare Investments".
 */
interface ExtraSearchPage extends NavSearchEntry {
  parentPath: string | null
  keywords?: string
}

const EXTRA_SEARCH_PAGES: ExtraSearchPage[] = [
  {
    id: 'my-profile',
    label: 'My Profile',
    icon: 'user-cog',
    path: '/my-profile',
    trail: [],
    parentPath: null,
    keywords: 'account personal details photo avatar',
  },
  {
    id: 'assistant',
    label: 'Assistant',
    icon: 'sparkles',
    path: '/assistant',
    trail: [],
    parentPath: null,
    keywords: 'chat ask help ai',
  },
]

/**
 * The full search index: every page in the rail, plus the off-rail pages above
 * whose parent survived menu-list filtering.
 */
export const flattenNav = (nodes: NavNode[]): NavSearchEntry[] => {
  const fromTree = flattenTree(nodes)
  const paths = new Set(fromTree.map((e) => e.path))
  const extras = EXTRA_SEARCH_PAGES.filter(
    (p) =>
      !paths.has(p.path) &&
      (p.parentPath === null || paths.has(p.parentPath)),
  )
  return [...fromTree, ...extras]
}

/**
 * Ranks pages against a query. Matching is case- and separator-insensitive and
 * runs over the label, its breadcrumb, and the path, so "regular", "attendance
 * regularization" and "/time-attendance" all find the same page.
 *
 * Ranking keeps the obvious answer first: a label that starts with the query
 * beats one that merely contains it, which beats a breadcrumb/path-only hit.
 */
export const searchNav = (
  entries: NavSearchEntry[],
  query: string,
  limit = 8
): NavSearchEntry[] => {
  const norm = (s: string) => s.toLowerCase().replace(/[\s_&/-]+/g, ' ').trim()
  const q = norm(query)
  if (!q) return []

  return entries
    .map((entry) => {
      const label = norm(entry.label)
      const haystack = norm(
        [entry.label, ...entry.trail, entry.path, entry.keywords ?? ''].join(' ')
      )
      let score = -1
      if (label === q) score = 0
      else if (label.startsWith(q)) score = 1
      else if (label.includes(q)) score = 2
      else if (haystack.includes(q)) score = 3
      // Every whitespace-separated term present somewhere still counts, so
      // "leave bal" and "balance leave" both reach Leave Balances.
      else if (q.split(' ').every((t) => haystack.includes(t))) score = 4
      return { entry, score }
    })
    .filter((r) => r.score >= 0)
    .sort((a, b) => a.score - b.score || a.entry.label.localeCompare(b.entry.label))
    .slice(0, limit)
    .map((r) => r.entry)
}
