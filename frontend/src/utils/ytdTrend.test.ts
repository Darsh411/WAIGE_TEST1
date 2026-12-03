import { describe, expect, it } from 'vitest'
import {
  buildTrendGroups,
  classifyComponent,
  yearTotal,
  type TrendSeries,
} from './ytdTrend'

const series = (
  description: string,
  months: Record<string, number>,
  addOrDeduct?: string,
  isSubtotal = false
): TrendSeries => ({ description, months, addOrDeduct, isSubtotal })

const MONTHS = [
  { key: '2026-04', label: 'Apr 2026' },
  { key: '2026-05', label: 'May 2026' },
]

describe('YTD trend — classification', () => {
  it('follows the API add/deduct flag', () => {
    expect(classifyComponent(series('Basic', { a: 100 }, 'Add'))).toBe('earning')
    expect(classifyComponent(series('Travel', { a: 100 }, 'Reimburse'))).toBe('earning')
    expect(classifyComponent(series('PF', { a: -100 }, 'Deduct'))).toBe('deduction')
  })

  it('falls back to the sign when the flag is missing', () => {
    expect(classifyComponent(series('Basic', { a: 100 }))).toBe('earning')
    expect(classifyComponent(series('PF', { a: -100 }))).toBe('deduction')
  })

  it('trusts the flag over a subtotal-looking name', () => {
    expect(classifyComponent(series('Internet Allowance', { a: 9 }, 'Add', true))).toBe('earning')
  })

  it('ignores subtotals and employer contributions', () => {
    expect(classifyComponent(series('Gross', { a: 9 }, undefined, true))).toBe('ignored')
    expect(classifyComponent(series('Gross Earnings', { a: 9 }, 'Add', true))).toBe('ignored')
    expect(classifyComponent(series('Net Pay', { a: 9 }, 'Subtotal'))).toBe('ignored')
    expect(classifyComponent(series('Employer PF', { a: 9 }, 'Add'))).toBe('ignored')
  })
})

describe('YTD trend — summary groups', () => {
  const groups = buildTrendGroups(
    [
      series('HRA', { '2026-04': 400, '2026-05': 400 }, 'Add'),
      series('Basic', { '2026-04': 1000, '2026-05': 1200 }, 'Add'),
      series('PF', { '2026-04': -120, '2026-05': -144 }, 'Deduct'),
      series('Bonus', { '2026-04': 0, '2026-05': 0 }, 'Add'),
      series('CTC', { '2026-04': 9999 }, 'Subtotal', true),
    ],
    MONTHS
  )
  const [gross, deductions, net] = groups

  it('builds gross, deductions and net in that order', () => {
    expect(groups.map((g) => g.key)).toEqual(['gross', 'deductions', 'net'])
  })

  it('sums gross from earnings, ignoring subtotal rows', () => {
    expect(gross.months).toEqual({ '2026-04': 1400, '2026-05': 1600 })
  })

  it('reports deductions as positive magnitudes', () => {
    expect(deductions.months).toEqual({ '2026-04': 120, '2026-05': 144 })
    expect(deductions.contributors[0].months['2026-04']).toBe(120)
  })

  it('computes net as gross minus deductions', () => {
    expect(net.months).toEqual({ '2026-04': 1280, '2026-05': 1456 })
    expect(net.contributors.map((c) => c.description)).toEqual([
      'Gross Pay',
      'Total Deductions',
    ])
  })

  it('lists contributors largest first and drops ones that never moved', () => {
    expect(gross.contributors.map((c) => c.description)).toEqual(['Basic', 'HRA'])
  })

  it('sums magnitude across every month of the year', () => {
    expect(yearTotal(series('Basic', { a: 100, b: 250, c: -50 }))).toBe(400)
  })
})

/* The live /employees/ytd-report sends only { item, month, amount }: no
   add/deduct flag, every amount positive, rows in payslip order. */
describe('YTD trend — live API shape (no flag, positive amounts)', () => {
  const row = (description: string, amount: number, order: number): TrendSeries => ({
    description,
    months: { '2026-04': amount, '2026-05': amount },
    isSubtotal: /gross|total|net|cost to company|ctc/i.test(description),
    order,
  })
  const report = [
    row('CTC', 150000, 0),
    row('BASIC SALARY', 60000, 1),
    row('HRA', 24000, 2),
    row('SPECIAL ALLOWANCE', 18500, 3),
    row('GROSS SALARY', 102500, 4),
    row('PROVIDENT FUND', 7200, 5),
    row('PROFESSIONAL TAX', 200, 6),
    row('INCOME TAX', 9800, 7),
    row('TOTAL DEDUCTION', 17200, 8),
    row('NET SALARY', 85300, 9),
    row('EMPLOYER PF', 7200, 10),
  ]
  const [gross, deductions, net] = buildTrendGroups(report, MONTHS)

  it('draws three distinct lines from the payroll system’s own totals', () => {
    expect(gross.months['2026-04']).toBe(102500)
    expect(deductions.months['2026-04']).toBe(17200)
    expect(net.months['2026-04']).toBe(85300)
  })

  it('puts rows before Gross under Gross Pay', () => {
    expect(gross.contributors.map((c) => c.description)).toEqual([
      'BASIC SALARY',
      'HRA',
      'SPECIAL ALLOWANCE',
    ])
  })

  it('puts rows between Gross and Total Deductions under deductions', () => {
    expect(deductions.contributors.map((c) => c.description)).toEqual([
      'INCOME TAX',
      'PROVIDENT FUND',
      'PROFESSIONAL TAX',
    ])
  })

  it('leaves CTC and rows after the totals out', () => {
    const all = [...gross.contributors, ...deductions.contributors].map((c) => c.description)
    expect(all).not.toContain('CTC')
    expect(all).not.toContain('EMPLOYER PF')
  })

  it('without a Total Deductions row, deductions run up to Net', () => {
    const noTotal = report.filter((r) => r.description !== 'TOTAL DEDUCTION')
    const [, d, n] = buildTrendGroups(noTotal, MONTHS)
    expect(d.months['2026-04']).toBe(17200)
    expect(n.months['2026-04']).toBe(85300)
  })
})
