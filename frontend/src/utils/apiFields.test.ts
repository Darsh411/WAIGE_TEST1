import { describe, it, expect } from 'vitest'
import { formatPayPeriod, pickField, pickNumber, pickString } from './apiFields'

describe('pickField', () => {
  it('matches keys ignoring case, spaces, hyphens and underscores', () => {
    expect(pickField({ NPS_AMOUNT: 500 }, ['nps_amount'])).toBe(500)
    expect(pickField({ 'Nps Amount': 500 }, ['nps_amount'])).toBe(500)
    expect(pickField({ npsAmount: 500 }, ['nps_amount'])).toBe(500)
  })

  it('skips blank values and falls through to the next candidate', () => {
    expect(pickField({ pran: '   ', pran_no: 'P123' }, ['pran', 'pran_no'])).toBe('P123')
    expect(pickField({ amount: null, cal_amount: 7 }, ['amount', 'cal_amount'])).toBe(7)
  })

  it('falls back to a pattern that matches the whole key', () => {
    expect(pickField({ employee_pran_number: 'P9' }, ['pran'], /pran/)).toBe('P9')
    // 'payperiod' must NOT be mistaken for a percentage field.
    expect(
      pickField({ payperiod: '072026' }, ['vpf_per'], /^(vpf)?(per|pct|percent)$/)
    ).toBeUndefined()
  })

  it('returns undefined for a missing field or a missing row', () => {
    expect(pickField({ a: 1 }, ['b'])).toBeUndefined()
    expect(pickField(null, ['b'])).toBeUndefined()
  })
})

describe('pickNumber', () => {
  it('parses numbers and the grouped strings legacy endpoints send', () => {
    expect(pickNumber({ cal_amount: 1234.5 }, ['cal_amount'])).toBe(1234.5)
    expect(pickNumber({ cal_amount: '1,234.50' }, ['cal_amount'])).toBe(1234.5)
    expect(pickNumber({ cal_amount: '₹ 1,234.50' }, ['cal_amount'])).toBe(1234.5)
    expect(pickNumber({ vpf_per: '10' }, ['vpf_per'])).toBe(10)
  })

  it('distinguishes a real zero from a missing field', () => {
    expect(pickNumber({ amount: 0 }, ['amount'])).toBe(0)
    expect(pickNumber({}, ['amount'])).toBeNull()
    expect(pickNumber({ amount: 'n/a' }, ['amount'])).toBeNull()
  })
})

describe('pickString', () => {
  it('trims strings and stringifies numbers', () => {
    expect(pickString({ pran: ' P123 ' }, ['pran'])).toBe('P123')
    expect(pickString({ recordid: 42 }, ['recordid'])).toBe('42')
    expect(pickString({ pran: '' }, ['pran'])).toBeNull()
  })
})

describe('formatPayPeriod', () => {
  it('renders every shape this API sends as a readable month', () => {
    expect(formatPayPeriod('2026-07')).toBe('July 2026')
    expect(formatPayPeriod('2026-07-01')).toBe('July 2026')
    expect(formatPayPeriod('07/2026')).toBe('July 2026')
    expect(formatPayPeriod('072026')).toBe('July 2026')
    expect(formatPayPeriod('202607')).toBe('July 2026')
  })

  it('passes through anything it cannot read, and handles empties', () => {
    expect(formatPayPeriod('July 2026')).toBe('July 2026')
    expect(formatPayPeriod('999999')).toBe('999999')
    expect(formatPayPeriod('')).toBe('')
    expect(formatPayPeriod(null)).toBe('')
  })
})

// The declaration pages read every field through the pickers above, so the same
// row survives whatever spelling the backend happens to use.
describe('declaration payload variants', () => {
  const readVpf = (row: Record<string, unknown>) => ({
    month: formatPayPeriod(
      pickString(
        row,
        ['payperiod', 'pay_period', 'salary_month', 'month', 'period', 'monthyear'],
        /^(pay|salary|payroll)?(period|month|monthyear)$/
      )
    ),
    pct: pickNumber(
      row,
      ['vpf_per', 'vpf_pct', 'vpf_percentage', 'vpf_percent', 'percentage', 'percent'],
      /^(vpf|emp|employee)?(per|pct|perc|percent|percentage)$/
    ),
    amount: pickNumber(
      row,
      ['cal_amount', 'calculated_amount', 'vpf_amount', 'vpfamount', 'amount', 'vpf_value'],
      /^(vpf|cal|calc|calculated|emp|employee)?(amount|amt|value)$/
    ),
  })

  it.each([
    ['documented', { payperiod: '2026-07', vpf_per: 10, cal_amount: 6000 }],
    ['upper case', { PAYPERIOD: '2026-07', VPF_PER: 10, CAL_AMOUNT: 6000 }],
    ['camelCase', { payPeriod: '2026-07', vpfPer: 10, calAmount: 6000 }],
    [
      'alternate names',
      { salary_month: '072026', vpf_percentage: '10', calculated_amount: '6,000.00' },
    ],
  ])('reads the %s payload', (_name, row) => {
    expect(readVpf(row)).toEqual({ month: 'July 2026', pct: 10, amount: 6000 })
  })
})
