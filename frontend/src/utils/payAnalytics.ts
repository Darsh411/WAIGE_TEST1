import { pickNumber, pickString, toIsoPeriod } from './apiFields'

// Parser for /payroll/analytics/pay-info-details.
//
// Unlike the CTC endpoints this one IS a flat row list, but it covers several
// pay periods at once — one block of ~30 paycodes per period:
//
//   { payperiod: 'July 2026', paycode: 'BASIC', paydesc: 'BASIC SALARY',
//     amount: '6E+4', addordeduct: 'Add', pay_type: 'Formula',
//     month_days: '31.00', lop: '0.00', working_days: '31.00' }
//
// Two things to know about the values:
//   * every number arrives as a STRING, and the larger ones in scientific
//     notation ('1.5E+5' = 150000). Number() reads those correctly, which is
//     what pickNumber uses.
//   * month_days / lop / working_days repeat on every row of a period — they
//     describe the period, not the paycode.

export interface PayCode {
  code: string
  description: string
  amount: number
  /** Add | Deduct | Reimburse | Subtotal, as the API reports it. */
  addOrDeduct: string
  /** Fixed | Formula | Flexi | Arrear | PF | Tax | Loan | Adhoc … */
  payType: string
  /** Bucket the chart colours by. */
  bucket: 'earning' | 'deduction' | 'total' | 'employer'
}

export interface PayPeriod {
  /** As sent, e.g. 'July 2026'. */
  label: string
  /** 'YYYY-MM', for sorting newest first. */
  iso: string | null
  monthDays: number | null
  workingDays: number | null
  lop: number | null
  codes: PayCode[]
}

/* Totals and subtotals are the payroll system's own summary lines; employer
 * contributions are a cost to the company rather than employee pay. Both are
 * separated from ordinary earnings and deductions so a chart does not add a
 * subtotal on top of the lines it already summarises. */
const TOTALS = new Set(['CTC', 'GROSS', 'TOTDED', 'NETPAY'])

const bucketOf = (code: string, addOrDeduct: string): PayCode['bucket'] => {
  const c = code.toUpperCase()
  // ERPF / ERESI and their arrears — employer-side contributions.
  if (/^A?ER/.test(c)) return 'employer'
  if (TOTALS.has(c) || addOrDeduct.toLowerCase() === 'subtotal') return 'total'
  if (addOrDeduct.toLowerCase() === 'deduct') return 'deduction'
  return 'earning'
}

type Row = Record<string, unknown>

/**
 * Groups the flat list into periods, newest first, keeping the API's own
 * paycode order inside each period (CTC → earnings → GROSS → deductions →
 * TOTDED → NETPAY → employer), which is the order a payslip reads in.
 */
export const parsePayPeriods = (rows: unknown[]): PayPeriod[] => {
  const byPeriod = new Map<string, PayPeriod>()

  for (const raw of rows) {
    if (!raw || typeof raw !== 'object') continue
    const r = raw as Row

    const label = pickString(r, ['payperiod', 'pay_period', 'reqmonthyear_payperiod'])
    if (!label) continue

    let period = byPeriod.get(label)
    if (!period) {
      period = {
        label,
        iso: toIsoPeriod(label),
        monthDays: pickNumber(r, ['month_days', 'monthdays']),
        workingDays: pickNumber(r, ['working_days', 'workingdays', 'payable_days']),
        lop: pickNumber(r, ['lop', 'loss_of_pay']),
        codes: [],
      }
      byPeriod.set(label, period)
    }

    const code = pickString(r, ['paycode', 'pay_code', 'code'])
    const amount = pickNumber(r, ['amount', 'value'])
    if (!code || amount === null) continue

    const addOrDeduct = pickString(r, ['addordeduct', 'add_or_deduct']) ?? ''
    period.codes.push({
      code,
      description: pickString(r, ['paydesc', 'pay_desc', 'description']) ?? code,
      amount,
      addOrDeduct,
      payType: pickString(r, ['pay_type', 'paytype']) ?? '',
      bucket: bucketOf(code, addOrDeduct),
    })
  }

  // Newest period first. Anything unparseable keeps its arrival order at the end.
  return [...byPeriod.values()].sort((a, b) => {
    if (a.iso && b.iso) return b.iso.localeCompare(a.iso)
    return a.iso ? -1 : b.iso ? 1 : 0
  })
}

/**
 * Chart series for one period. Zero rows are dropped: roughly half the codes in
 * a period are arrears sitting at 0, and a zero bar draws nothing while still
 * taking an axis slot.
 */
export const chartSeries = (period: PayPeriod | null) =>
  (period?.codes ?? [])
    .filter((c) => c.amount !== 0)
    .map((c) => ({ name: c.code, amount: c.amount, type: c.bucket, full: c.description }))
