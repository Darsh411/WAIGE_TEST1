import { normKey, pickNumber, pickString } from './apiFields'

// Parser for the CTC payloads shared by /payroll/current-ctc and
// /payroll/flex-breakup.
//
// Neither response is a row list. Both arrive as a single record holding one
// JSON column named `ctc_details_json`, but the sections inside it differ per
// endpoint — and so do the column names for the same values.
//
//   current-ctc:
//     ctc_summary:           [ { effective_date, yearly_amount, monthly_amount } ]
//     pay_elements:          [ { pay_description, pay_element_type,
//                                latest_annual_amount, latest_monthly_amount } ]
//
//   flex-breakup:
//     ctc_details:           [ { effective_date, yearly_amount, monthly_amount, prorated_ctc } ]
//     fixed_retrials_salary: [ { paycode, paydesc, nature_of_pay_DESC,
//                                MONTH_AMOUNT, total_payable, effective_date } ]
//     flexi_plan:            [ ...same plus LOSS_OF_PAY, PAID_TILL_DATE,
//                                Balance_pay, paycat_exeord ]
//     total_ctc_reconcil:    { total_payable, loss_of_pay, paid_till_date, balance_pay }
//     rounding_off_diff:     { ...same }
//
// Cases and conventions are mixed inside a single object (`MONTH_AMOUNT` beside
// `paydesc` beside `nature_of_pay_DESC`), and the two endpoints name the same
// figure differently (`MONTH_AMOUNT` vs `latest_monthly_amount`). Every read
// therefore goes through the tolerant helpers rather than a literal key, and
// one element mapper covers both.

export interface CtcSummary {
  effectiveDate: string | null
  annualCtc: number | null
  monthlyAmount: number | null
  proratedCtc: number | null
}

export interface CtcElement {
  paycode: string | null
  description: string
  natureOfPay: string
  effectiveDate: string | null
  monthAmount: number | null
  totalPayable: number | null
  lop: number | null
  paidTillDate: number | null
  balancePayable: number | null
  /** paycat_exeord — the payroll system's own display order. */
  order: number | null
}

export interface CtcRecon {
  totalPayable: number | null
  lop: number | null
  paidTillDate: number | null
  balancePayable: number | null
}

export interface CtcBreakup {
  summary: CtcSummary | null
  /** Company-defined rows: fixed payroll and retirals. */
  fixed: CtcElement[]
  /** Employee-allocated rows: flexi benefits and balancing components. */
  flexi: CtcElement[]
  /** Both lists together, for screens that show one table. */
  elements: CtcElement[]
  recon: CtcRecon | null
  rounding: CtcRecon | null
}

type Row = Record<string, unknown>

const asRow = (v: unknown): Row | null =>
  v != null && typeof v === 'object' && !Array.isArray(v) ? (v as Row) : null

/** Case/underscore-insensitive property read. */
const prop = (row: Row | null, ...names: string[]): unknown => {
  if (!row) return undefined
  const wanted = names.map(normKey)
  for (const [k, v] of Object.entries(row)) {
    if (wanted.includes(normKey(k))) return v
  }
  return undefined
}

const asList = (v: unknown): Row[] =>
  Array.isArray(v) ? v.filter((r): r is Row => asRow(r) !== null) : []

const toElement = (r: Row): CtcElement => ({
  paycode: pickString(r, ['paycode', 'pay_code', 'code']),
  description:
    pickString(r, ['paydesc', 'pay_desc', 'pay_description', 'description']) ?? '—',
  natureOfPay:
    pickString(r, [
      'nature_of_pay_DESC',
      'nature_of_pay_desc',
      'nature_of_pay',
      'pay_element_type',
    ]) ?? '—',
  effectiveDate: pickString(r, ['effective_date', 'effectivedate', 'efffrom']),
  // flex-breakup calls these MONTH_AMOUNT / total_payable; current-ctc calls
  // the same two latest_monthly_amount / latest_annual_amount.
  monthAmount: pickNumber(r, [
    'MONTH_AMOUNT',
    'month_amount',
    'monthly_amount',
    'latest_monthly_amount',
  ]),
  totalPayable: pickNumber(r, [
    'total_payable',
    'yearly_amount',
    'annual_amount',
    'latest_annual_amount',
  ]),
  lop: pickNumber(r, ['LOSS_OF_PAY', 'loss_of_pay', 'lop']),
  paidTillDate: pickNumber(r, ['PAID_TILL_DATE', 'paid_till_date', 'paidtilldate']),
  balancePayable: pickNumber(r, ['Balance_pay', 'balance_pay', 'balance_payable']),
  order: pickNumber(r, ['paycat_exeord', 'exeord', 'display_order', 'sort_order']),
})

const toRecon = (v: unknown): CtcRecon | null => {
  const r = asRow(v) ?? asList(v)[0]
  if (!r) return null
  return {
    totalPayable: pickNumber(r, ['total_payable', 'totalpayable']),
    lop: pickNumber(r, ['loss_of_pay', 'LOSS_OF_PAY', 'lop']),
    paidTillDate: pickNumber(r, ['paid_till_date', 'PAID_TILL_DATE']),
    balancePayable: pickNumber(r, ['balance_pay', 'Balance_pay', 'balance_payable']),
  }
}

/** Rows carry the payroll system's own display order; fall back to API order. */
const inOrder = (rows: CtcElement[]): CtcElement[] =>
  rows.every((r) => r.order === null)
    ? rows
    : [...rows].sort((a, b) => (a.order ?? Infinity) - (b.order ?? Infinity))

/**
 * Reads the breakup out of whatever the endpoint returned.
 *
 * Tolerates the JSON column being absent — if a future response inlines the
 * five sections on the record itself, or hands back a plain element list, both
 * still parse rather than rendering an empty screen.
 */
export const parseCtcBreakup = (rows: unknown[]): CtcBreakup | null => {
  const first = asRow(rows[0])
  if (!first) return null

  // The sections normally sit inside a single JSON column.
  const container =
    asRow(prop(first, 'ctc_details_json', 'ctc_details_JSON', 'ctcdetailsjson')) ??
    first

  // current-ctc names this section ctc_summary; flex-breakup names it ctc_details.
  const summaryRow =
    asList(prop(container, 'ctc_details', 'ctc_summary'))[0] ?? null
  const summary: CtcSummary | null = summaryRow
    ? {
        effectiveDate: pickString(summaryRow, ['effective_date', 'effectivedate']),
        annualCtc: pickNumber(summaryRow, ['yearly_amount', 'annual_ctc', 'ctc']),
        monthlyAmount: pickNumber(summaryRow, ['monthly_amount', 'month_amount']),
        proratedCtc: pickNumber(summaryRow, ['prorated_ctc', 'proratedctc']),
      }
    : null

  const fixed = inOrder(
    asList(prop(container, 'fixed_retrials_salary', 'fixed_retirals_salary', 'fixed_salary'))
      .map(toElement)
  )
  const flexi = inOrder(
    asList(prop(container, 'flexi_plan', 'flexiplan', 'flexi')).map(toElement)
  )

  /* current-ctc returns one flat list instead of the split pair. Use it when
   * present; otherwise the two lists concatenated are the same set. */
  const flat = asList(prop(container, 'pay_elements', 'payelements')).map(toElement)
  const elements = flat.length > 0 ? flat : [...fixed, ...flexi]

  // Nothing recognisable — let the caller show its empty state rather than an
  // all-dashes table built from a shape we did not understand.
  if (!summary && elements.length === 0) return null

  return {
    summary,
    fixed,
    flexi,
    elements,
    recon: toRecon(prop(container, 'total_ctc_reconcil', 'total_ctc_reconciliation')),
    rounding: toRecon(prop(container, 'rounding_off_diff', 'rounding_off_difference')),
  }
}
