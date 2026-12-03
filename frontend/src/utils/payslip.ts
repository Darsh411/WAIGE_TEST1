import { pickNumber, pickString } from './apiFields'
import type {
  PayslipBreakdown,
  PayslipLine,
  PayslipRow,
} from '../types/employee'

// Parser for the updated /v1/employees/payslip response.
//
// The endpoint returns one array in which each row carries an earning (the `a*`
// fields) and a deduction (the `d*` fields) at the same ordinal position:
//
//   { aexeord: 1, apaycode: 'BASIC SALARY', aamount: '15000',
//     ytdaamount: '6E+4', aaddordeduct: 'Add',
//     dexeord: 1, dpaycode: 'PROVIDENT FUND', damount: '3480',
//     ytddaamount: '13920', daddordeduct: 'Deduct' }
//
// The two sides are INDEPENDENT lists that happen to travel together — the
// deduction on a row has nothing to do with the earning beside it. A payslip
// almost always has a different number of earnings than deductions, so the
// shorter side runs out first and those rows carry only one half. Reading a row
// as a single record would invent pairings and drop the tail of the longer
// list; splitting the sides apart is the only faithful reading.
//
// Amounts arrive as strings, the larger ones in scientific notation
// ('6E+4' = 60000), which is what pickNumber already handles.

type Row = Record<string, unknown>

/** Blank pay codes mark the padding rows the shorter side leaves behind. */
const isPresent = (payCode: string | null): payCode is string =>
  payCode !== null && payCode.trim() !== ''

/**
 * Reads one side of a row. `keys` are listed most-specific first so a row using
 * legacy spellings still resolves, and the doubled-'a' `ytddaamount` is matched
 * exactly as the API sends it.
 */
const readSide = (
  row: Row,
  orderKeys: string[],
  codeKeys: string[],
  amountKeys: string[],
  ytdKeys: string[],
  fallbackOrder: number
): PayslipLine | null => {
  const payCode = pickString(row, codeKeys)
  if (!isPresent(payCode)) return null
  return {
    order: pickNumber(row, orderKeys) ?? fallbackOrder,
    payCode,
    amount: pickNumber(row, amountKeys),
    ytdAmount: pickNumber(row, ytdKeys),
  }
}

/** Sum of the non-null values, treating absent amounts as zero. */
const sum = (lines: PayslipLine[], field: 'amount' | 'ytdAmount'): number =>
  lines.reduce((total, line) => total + (line[field] ?? 0), 0)

/**
 * Splits the paired rows into the two lists a payslip actually shows, each in
 * the API's own display order, plus the totals derived from them.
 *
 * Totals are computed here rather than read from the payload: the response
 * carries no GROSS/TOTDED/NETPAY line, so every figure shown is the sum of the
 * lines above it.
 */
export const splitPayslipRows = (rows: unknown[]): PayslipBreakdown => {
  const earnings: PayslipLine[] = []
  const deductions: PayslipLine[] = []

  rows.forEach((raw, i) => {
    if (!raw || typeof raw !== 'object') return
    const row = raw as PayslipRow as Row

    const earning = readSide(
      row,
      ['aexeord'],
      ['apaycode'],
      ['aamount'],
      ['ytdaamount'],
      i + 1
    )
    if (earning) earnings.push(earning)

    const deduction = readSide(
      row,
      ['dexeord'],
      ['dpaycode'],
      ['damount'],
      ['ytddaamount'],
      i + 1
    )
    if (deduction) deductions.push(deduction)
  })

  // The API sends them in order already; sorting keeps the view stable if a
  // future payload arrives shuffled.
  earnings.sort((a, b) => a.order - b.order)
  deductions.sort((a, b) => a.order - b.order)

  const grossEarnings = sum(earnings, 'amount')
  const totalDeductions = sum(deductions, 'amount')
  const ytdGrossEarnings = sum(earnings, 'ytdAmount')
  const ytdTotalDeductions = sum(deductions, 'ytdAmount')

  return {
    earnings,
    deductions,
    grossEarnings,
    totalDeductions,
    netPay: grossEarnings - totalDeductions,
    ytdGrossEarnings,
    ytdTotalDeductions,
    ytdNetPay: ytdGrossEarnings - ytdTotalDeductions,
  }
}

/** True when the payslip carried no earnings and no deductions. */
export const isEmptyPayslip = (breakdown: PayslipBreakdown): boolean =>
  breakdown.earnings.length === 0 && breakdown.deductions.length === 0

const MONTHS_EN = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

/**
 * 'YYYY-MM' → the 'July 2025' label the endpoint matches on.
 *
 * Deliberately NOT formatMonthLong: that renders through toLocaleDateString for
 * display, so a German browser produces 'Juli 2025' and the API matches
 * nothing. The month name sent to the API is always English.
 *
 * Returns null when the period isn't a readable 'YYYY-MM'.
 */
export const toPayPeriodLabel = (isoPeriod: string | null | undefined): string | null => {
  if (!isoPeriod) return null
  const m = isoPeriod.match(/^(\d{4})-(\d{2})$/)
  if (!m) return null
  const month = MONTHS_EN[Number(m[2]) - 1]
  return month ? `${month} ${m[1]}` : null
}

/** The calendar month of `now` as the same English 'October 2026' label. */
export const currentPayPeriodLabel = (now: Date = new Date()): string =>
  `${MONTHS_EN[now.getMonth()]} ${now.getFullYear()}`
