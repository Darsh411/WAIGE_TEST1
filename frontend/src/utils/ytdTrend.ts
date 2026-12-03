/**
 * Data model for the YTD salary trend chart.
 *
 * The chart reads the same pivoted data as the YTD table, along the month axis
 * instead of the row axis. A YTD report routinely carries twenty pay
 * descriptions, and drawing them all at once is unreadable — so the chart
 * summarises them into three lines (Gross Pay, Total Deductions, Net Pay), and
 * each of those can be opened to show the components that make it up.
 */

export interface TrendSeries {
  /** Pay description, e.g. 'Basic'. */
  description: string
  /** Month key -> amount, keyed the same way as the table's month columns. */
  months: Record<string, number>
  /** Subtotal rows (Gross / Net / Total) — the table's accent rows. */
  isSubtotal: boolean
  /** Add | Deduct | Reimburse | Subtotal, as the API reports it. The live
   *  YTD endpoint sends no such flag — only { item, month, amount }. */
  addOrDeduct?: string
  /** Position in the API's row order, which follows the payslip: earnings,
   *  Gross, deductions, Total Deductions, Net. */
  order?: number
}

export interface TrendMonth {
  key: string
  label: string
}

export type TrendGroupKey = 'gross' | 'deductions' | 'net'

export interface TrendGroup {
  key: TrendGroupKey
  label: string
  /** Month key -> total for the group. Deductions are positive magnitudes. */
  months: Record<string, number>
  /** The lines this group is built from, largest first. Net Pay's are the
   *  Gross Pay and Total Deductions groups themselves. */
  contributors: TrendSeries[]
}

export type ComponentKind = 'earning' | 'deduction' | 'ignored'

/** Total across the year — used to rank which components matter most. */
export const yearTotal = (s: { months: Record<string, number> }): number =>
  Object.values(s.months).reduce((sum, n) => sum + Math.abs(n), 0)

/**
 * Which side of the payslip a row sits on.
 *
 * Subtotals are the payroll system's own summary lines — counting them would
 * add Gross on top of the earnings it already sums. Employer contributions are
 * a cost to the company, not employee pay. Both are left out.
 *
 * A row is a subtotal when the API flags it so, or when its name is one as a
 * whole word — the table's looser accent match would also catch a component
 * like 'Internet Allowance', so it only decides when there is no flag at all.
 *
 * The rest are sorted by, in order of trust:
 *   1. the add/deduct flag, when the API sends one;
 *   2. the payslip order — the live endpoint sends no flag, and its amounts are
 *      all positive, but its rows run earnings → Gross → deductions → Total
 *      Deductions → Net, so a row's position between those subtotal rows says
 *      which side it is on;
 *   3. the sign, as a last resort when there are no subtotal rows to go by.
 */
const SUBTOTAL_NAME = /\b(gross|net(\s*(pay|salary|amount))?|total|ctc|cost to company)\b/i

/** The payroll system's own summary rows, found by name. */
export interface SubtotalRows {
  gross?: TrendSeries
  deductions?: TrendSeries
  net?: TrendSeries
}

export const findSubtotalRows = (series: TrendSeries[]): SubtotalRows => ({
  gross: series.find((s) => /\bgross\b/i.test(s.description)),
  deductions: series.find((s) => /\btotal\s*ded/i.test(s.description)),
  net: series.find((s) => /\bnet(\s*(pay|salary|amount))?\b/i.test(s.description)),
})

export const classifyComponent = (
  s: TrendSeries,
  subtotals: SubtotalRows = {}
): ComponentKind => {
  const flag = s.addOrDeduct?.trim().toLowerCase() ?? ''
  if (/employer/i.test(s.description)) return 'ignored'
  if (flag === 'subtotal' || SUBTOTAL_NAME.test(s.description)) return 'ignored'
  if (flag === 'deduct') return 'deduction'
  if (flag) return 'earning'
  if (s.isSubtotal) return 'ignored'

  const grossAt = subtotals.gross?.order
  const endAt = (subtotals.deductions ?? subtotals.net)?.order
  if (s.order !== undefined && grossAt !== undefined) {
    if (s.order < grossAt) return 'earning'
    if (endAt === undefined || s.order < endAt) return 'deduction'
    // After the totals: employer contributions and similar — not employee pay.
    return 'ignored'
  }

  const net = Object.values(s.months).reduce((sum, n) => sum + n, 0)
  return net < 0 ? 'deduction' : 'earning'
}

/** Same row with every amount as a positive magnitude. */
const magnitude = (s: TrendSeries): TrendSeries => ({
  ...s,
  months: Object.fromEntries(
    Object.entries(s.months).map(([k, v]) => [k, Math.abs(v)])
  ),
})

const sumByMonth = (
  series: TrendSeries[],
  months: TrendMonth[]
): Record<string, number> =>
  Object.fromEntries(
    months.map((m) => [
      m.key,
      series.reduce((sum, s) => sum + (s.months[m.key] ?? 0), 0),
    ])
  )

/** Components that moved at all, largest first — a flat zero line is noise. */
const ranked = (series: TrendSeries[]): TrendSeries[] =>
  series
    .filter((s) => yearTotal(s) > 0)
    .sort((a, b) => yearTotal(b) - yearTotal(a))

/** A subtotal row's figures on the chart's months, or undefined without one. */
const ownFigures = (
  row: TrendSeries | undefined,
  months: TrendMonth[],
  asMagnitude: boolean
): Record<string, number> | undefined =>
  row &&
  Object.fromEntries(
    months.map((m) => {
      const v = row.months[m.key] ?? 0
      return [m.key, asMagnitude ? Math.abs(v) : v]
    })
  )

/**
 * The three summary lines, each with the contributors it was built from.
 *
 * Each line is the payroll system's own subtotal row when the report has one,
 * so the chart shows exactly the Gross / Total Deductions / Net figures in the
 * table beneath it. Without that row the line is summed from its components.
 */
export const buildTrendGroups = (
  series: TrendSeries[],
  months: TrendMonth[]
): TrendGroup[] => {
  const subtotals = findSubtotalRows(series)
  const kind = (s: TrendSeries) => classifyComponent(s, subtotals)
  const earnings = ranked(series.filter((s) => kind(s) === 'earning'))
  const deductions = ranked(series.filter((s) => kind(s) === 'deduction').map(magnitude))

  const gross: TrendGroup = {
    key: 'gross',
    label: 'Gross Pay',
    months: ownFigures(subtotals.gross, months, true) ?? sumByMonth(earnings, months),
    contributors: earnings,
  }
  const deducted: TrendGroup = {
    key: 'deductions',
    label: 'Total Deductions',
    months:
      ownFigures(subtotals.deductions, months, true) ?? sumByMonth(deductions, months),
    contributors: deductions,
  }
  const net: TrendGroup = {
    key: 'net',
    label: 'Net Pay',
    months:
      ownFigures(subtotals.net, months, false) ??
      Object.fromEntries(
        months.map((m) => [m.key, gross.months[m.key] - deducted.months[m.key]])
      ),
    contributors: [
      { description: gross.label, months: gross.months, isSubtotal: true },
      { description: deducted.label, months: deducted.months, isSubtotal: true },
    ],
  }

  return [gross, deducted, net]
}
