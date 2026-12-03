import { describe, it, expect } from 'vitest'
import { NAV_ITEMS, flattenNav, searchNav } from '../navItems'

const all = flattenNav(NAV_ITEMS)

describe('nav search', () => {
  it('indexes every leaf page', () => {
    expect(all.length).toBeGreaterThan(20)
    expect(all.every((e) => e.path.startsWith('/'))).toBe(true)
  })

  it('finds a page by exact label', () => {
    expect(searchNav(all, 'Leave Balances')[0].path).toBe('/leave-balances')
  })

  it('finds a page by prefix', () => {
    expect(searchNav(all, 'analyt')[0].path).toBe('/analytics')
  })

  it('is separator- and case-insensitive', () => {
    expect(searchNav(all, 'LEAVE_REQUEST')[0].path).toBe('/leave-request')
  })

  it('matches out-of-order terms', () => {
    expect(searchNav(all, 'balance leave')[0].path).toBe('/leave-balances')
  })

  it('matches on path', () => {
    expect(searchNav(all, '/analytics')[0].path).toBe('/analytics')
  })

  it('returns nothing for a blank query', () => {
    expect(searchNav(all, '   ')).toEqual([])
  })

  it('reaches both attendance regularization screens', () => {
    const hits = searchNav(all, 'regularization')
    const paths = hits.map((h) => h.path)
    expect(paths).toContain('/time-attendance/regularization')
    expect(paths).toContain('/online-attendance/regularization')
  })

  it('gives every entry a breadcrumb when nested', () => {
    const nested = all.find((e) => e.path === '/leave-balances')!
    expect(nested.trail.length).toBeGreaterThan(0)
  })
})

/**
 * The search box routes straight to `path`, so a nav entry pointing at a route
 * that does not exist becomes a dead result the user can click into a blank
 * screen. Read AppRoutes as text rather than importing it: this asserts the
 * declared route table, not what the router resolves at runtime.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

describe('nav paths', () => {
  it('every nav path has a declared route', () => {
    const routesFile = readFileSync(
      resolve(process.cwd(), 'src/routes/AppRoutes.tsx'),
      'utf8'
    )
    const declared = new Set(
      [...routesFile.matchAll(/path="([^"]+)"/g)].map((m) => m[1])
    )
    const missing = all.map((e) => e.path).filter((p) => !declared.has(p))
    expect(missing).toEqual([])
  })
})

/**
 * Search deliberately reaches further than the sidebar. Pages removed from the
 * rail — or never in it — must still be findable, and findable by the words a
 * user would actually type rather than the label we happened to choose.
 */
describe('off-rail pages', () => {
  const pathsFor = (q: string) => searchNav(all, q).map((r) => r.path)

  it('finds Calculate Tax, which has no sidebar entry', () => {
    expect(pathsFor('calculate tax')).toContain('/payroll/declare-investments')
  })

  it('finds it by the short query too', () => {
    expect(pathsFor('tax')).toContain('/payroll/declare-investments')
  })

  it('finds the actual proof form', () => {
    expect(pathsFor('declare actual proof')).toContain('/payroll/actual-proof-form')
  })

  it('finds pages reachable only from the top bar', () => {
    expect(pathsFor('profile')).toContain('/my-profile')
    expect(pathsFor('assistant')).toContain('/assistant')
  })

  /* One level, not two: these pages used to sit inside a per-topic group, but
     once the declare/submit forms were delisted the group wrapped a single
     visible child, so the groups were flattened into the module. */
  it('shows the breadcrumb of the module it hangs off', () => {
    const hit = all.find((e) => e.path === '/payroll/declare-investments')!
    expect(hit.trail).toEqual(['Payroll Transactions'])
  })

  /* The rail no longer lists these, but menu-list gating still has to apply:
     an off-rail page is only offered while the entry it hangs off survived. */
  it('drops an off-rail page when its parent is filtered out', () => {
    const withoutParent = all.filter(
      (e) => e.path !== '/payroll/investment-declarations',
    )
    // flattenNav gates on the parent being present in the same tree, so a tree
    // built without that parent must not carry the child.
    const rebuilt = flattenNav(
      NAV_ITEMS.filter((n) => n.id !== 'payroll-txn'),
    )
    expect(rebuilt.map((e) => e.path)).not.toContain(
      '/payroll/declare-investments',
    )
    expect(withoutParent.length).toBeLessThan(all.length)
  })
})
