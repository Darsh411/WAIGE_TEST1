import { describe, it, expect } from 'vitest'
import { chartSeries, parsePayPeriods } from './payAnalytics'

// Rows copied from the real /payroll/analytics/pay-info-details response. Note
// the amounts are strings, and the large ones use scientific notation.
const row = (
  payperiod: string,
  paycode: string,
  amount: string,
  addordeduct: string,
  extra: Record<string, string> = {}
) => ({
  payperiod,
  paycode,
  paydesc: paycode,
  amount,
  addordeduct,
  pay_type: 'Formula',
  month_days: '31.00',
  lop: '0.00',
  working_days: '31.00',
  ...extra,
})

const ROWS = [
  row('July 2026', 'CTC', '1.5E+5', 'Add', { pay_type: 'Fixed' }),
  row('July 2026', 'BASIC', '6E+4', 'Add'),
  row('July 2026', 'ABASIC', '0', 'Add', { pay_type: 'Arrear' }),
  row('July 2026', 'HRA', '3E+4', 'Add'),
  row('July 2026', 'GROSS', '142800', 'Add'),
  row('July 2026', 'PF', '1800', 'Deduct', { pay_type: 'PF' }),
  row('July 2026', 'TDS', '8226', 'Deduct', { pay_type: 'Tax' }),
  row('July 2026', 'MED', '2000', 'Reimburse', { pay_type: 'Flexi' }),
  row('July 2026', 'TOTDED', '16226', 'Deduct'),
  row('July 2026', 'NETPAY', '126574', 'Subtotal'),
  row('July 2026', 'ERPF', '1800', 'Deduct', { pay_type: 'PF' }),
  row('June 2026', 'CTC', '1.5E+5', 'Add', {
    month_days: '30.00',
    working_days: '30.00',
  }),
  row('June 2026', 'NETPAY', '126527', 'Subtotal', {
    month_days: '30.00',
    working_days: '30.00',
  }),
  row('May 2026', 'CTC', '1.5E+5', 'Add'),
]

describe('parsePayPeriods', () => {
  const periods = parsePayPeriods(ROWS)

  it('groups the flat list into one entry per pay period', () => {
    expect(periods.map((p) => p.label)).toEqual(['July 2026', 'June 2026', 'May 2026'])
  })

  it('reads scientific-notation amounts sent as strings', () => {
    const ctc = periods[0].codes.find((c) => c.code === 'CTC')!
    expect(ctc.amount).toBe(150000)
    expect(periods[0].codes.find((c) => c.code === 'BASIC')!.amount).toBe(60000)
    expect(periods[0].codes.find((c) => c.code === 'HRA')!.amount).toBe(30000)
  })

  it('takes the period-level day counts off the rows that repeat them', () => {
    expect(periods[0].workingDays).toBe(31)
    expect(periods[1].workingDays).toBe(30)
    expect(periods[0].lop).toBe(0)
  })

  it('buckets totals, deductions, employer contributions and earnings apart', () => {
    const bucket = (code: string) =>
      periods[0].codes.find((c) => c.code === code)!.bucket
    expect(bucket('CTC')).toBe('total')
    expect(bucket('GROSS')).toBe('total')
    expect(bucket('TOTDED')).toBe('total')
    expect(bucket('NETPAY')).toBe('total') // addordeduct 'Subtotal'
    expect(bucket('PF')).toBe('deduction')
    expect(bucket('TDS')).toBe('deduction')
    expect(bucket('ERPF')).toBe('employer') // employer side, though 'Deduct'
    expect(bucket('BASIC')).toBe('earning')
    expect(bucket('MED')).toBe('earning') // 'Reimburse'
  })

  it('keeps the API payslip order within a period', () => {
    expect(periods[0].codes.map((c) => c.code).slice(0, 4)).toEqual([
      'CTC',
      'BASIC',
      'ABASIC',
      'HRA',
    ])
  })

  it('sorts periods newest first', () => {
    expect(periods[0].iso).toBe('2026-07')
    expect(periods[2].iso).toBe('2026-05')
  })
})

describe('chartSeries', () => {
  it('drops zero rows, which draw nothing but still take an axis slot', () => {
    const series = chartSeries(parsePayPeriods(ROWS)[0])
    expect(series.some((s) => s.name === 'ABASIC')).toBe(false)
    expect(series.every((s) => s.amount !== 0)).toBe(true)
  })

  it('returns an empty series for no period rather than throwing', () => {
    expect(chartSeries(null)).toEqual([])
  })
})
