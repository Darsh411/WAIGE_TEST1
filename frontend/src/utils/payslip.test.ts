import { describe, it, expect } from 'vitest'
import {
  splitPayslipRows,
  isEmptyPayslip,
  toPayPeriodLabel,
  currentPayPeriodLabel,
} from './payslip'

// The vendor's sample response, verbatim — four earnings against four
// deductions, amounts as strings and one YTD in scientific notation.
const SAMPLE = [
  {
    aexeord: 1, apaycode: 'BASIC SALARY', aamount: '15000',
    ytdaamount: '6E+4', aaddordeduct: 'Add',
    dexeord: 1, dpaycode: 'PROVIDENT FUND', damount: '3480',
    ytddaamount: '13920', daddordeduct: 'Deduct',
  },
  {
    aexeord: 2, apaycode: 'DEARNESS ALLOWANCE', aamount: '14000',
    ytdaamount: '56000', aaddordeduct: 'Add',
    dexeord: 2, dpaycode: 'PROFESSIONAL TAX', damount: '208',
    ytddaamount: '832', daddordeduct: 'Deduct',
  },
  {
    aexeord: 3, apaycode: 'HOUSE RENT ALLOWANCE', aamount: '14000',
    ytdaamount: '49500', aaddordeduct: 'Add',
    dexeord: 3, dpaycode: 'LABOUR WELFARE FUND', damount: '50',
    ytddaamount: '200', daddordeduct: 'Deduct',
  },
  {
    aexeord: 4, apaycode: 'CONVEYANCE ALLOWANCE', aamount: '14000',
    ytdaamount: '56000', aaddordeduct: 'Add',
    dexeord: 4, dpaycode: 'TAX DEDUCTED AT SOURCE', damount: '10222',
    ytddaamount: '39536', daddordeduct: 'Deduct',
  },
]

describe('splitPayslipRows', () => {
  it('reads the two sides of a row as separate lists', () => {
    const { earnings, deductions } = splitPayslipRows(SAMPLE)

    expect(earnings.map((e) => e.payCode)).toEqual([
      'BASIC SALARY', 'DEARNESS ALLOWANCE', 'HOUSE RENT ALLOWANCE',
      'CONVEYANCE ALLOWANCE',
    ])
    expect(deductions.map((d) => d.payCode)).toEqual([
      'PROVIDENT FUND', 'PROFESSIONAL TAX', 'LABOUR WELFARE FUND',
      'TAX DEDUCTED AT SOURCE',
    ])
  })

  it('parses string amounts, including scientific notation', () => {
    const { earnings } = splitPayslipRows(SAMPLE)

    expect(earnings[0].amount).toBe(15000)
    // '6E+4' is how the API reports 60000.
    expect(earnings[0].ytdAmount).toBe(60000)
  })

  it('totals each side and derives net pay', () => {
    const b = splitPayslipRows(SAMPLE)

    expect(b.grossEarnings).toBe(57000) // 15000 + 14000 * 3
    expect(b.totalDeductions).toBe(13960) // 3480 + 208 + 50 + 10222
    expect(b.netPay).toBe(43040)
  })

  it('totals the YTD column separately', () => {
    const b = splitPayslipRows(SAMPLE)

    expect(b.ytdGrossEarnings).toBe(221500) // 60000 + 56000 + 49500 + 56000
    expect(b.ytdTotalDeductions).toBe(54488) // 13920 + 832 + 200 + 39536
    expect(b.ytdNetPay).toBe(167012)
  })

  // The lists are independent, so the shorter one runs out first and its half
  // of the trailing rows arrives blank. Those must not become empty lines.
  it('keeps the tail of the longer list and drops the padding', () => {
    const rows = [
      {
        aexeord: 1, apaycode: 'BASIC SALARY', aamount: '15000',
        dexeord: 1, dpaycode: 'PROVIDENT FUND', damount: '3480',
      },
      { aexeord: 2, apaycode: 'HRA', aamount: '7000', dpaycode: '', damount: null },
      { aexeord: 3, apaycode: 'CONVEYANCE', aamount: '3000' },
    ]

    const { earnings, deductions } = splitPayslipRows(rows)

    expect(earnings).toHaveLength(3)
    expect(deductions).toHaveLength(1)
    expect(deductions[0].payCode).toBe('PROVIDENT FUND')
  })

  it('orders each list by its own ordinal, not by row position', () => {
    const rows = [
      { aexeord: 3, apaycode: 'THIRD', aamount: '3' },
      { aexeord: 1, apaycode: 'FIRST', aamount: '1' },
      { aexeord: 2, apaycode: 'SECOND', aamount: '2' },
    ]

    expect(splitPayslipRows(rows).earnings.map((e) => e.payCode)).toEqual([
      'FIRST', 'SECOND', 'THIRD',
    ])
  })

  it('keeps a line whose amount is missing, reporting it as null', () => {
    const { earnings } = splitPayslipRows([{ aexeord: 1, apaycode: 'ARREARS' }])

    expect(earnings).toHaveLength(1)
    expect(earnings[0].amount).toBeNull()
    expect(earnings[0].ytdAmount).toBeNull()
    // A null amount contributes nothing rather than breaking the total.
    expect(splitPayslipRows([{ aexeord: 1, apaycode: 'ARREARS' }]).grossEarnings).toBe(0)
  })

  it('ignores rows that are not objects', () => {
    expect(splitPayslipRows([null, undefined, 'x', 42]).earnings).toEqual([])
  })
})

describe('toPayPeriodLabel', () => {
  it('builds the label the endpoint matches on', () => {
    expect(toPayPeriodLabel('2025-07')).toBe('July 2025')
    expect(toPayPeriodLabel('2025-01')).toBe('January 2025')
    expect(toPayPeriodLabel('2025-12')).toBe('December 2025')
  })

  // The API matches an English month name, so this must not go through
  // toLocaleDateString the way the display label does.
  it('stays English regardless of the browser locale', () => {
    const de = new Date(2025, 6, 1).toLocaleDateString('de-DE', {
      month: 'long',
      year: 'numeric',
    })
    expect(de).toBe('Juli 2025')
    expect(toPayPeriodLabel('2025-07')).toBe('July 2025')
  })

  it('returns null for anything that is not YYYY-MM', () => {
    expect(toPayPeriodLabel('July 2025')).toBeNull()
    expect(toPayPeriodLabel('2025-13')).toBeNull()
    expect(toPayPeriodLabel(null)).toBeNull()
    expect(toPayPeriodLabel('')).toBeNull()
  })
})

describe('currentPayPeriodLabel', () => {
  it('labels the calendar month of the given date', () => {
    expect(currentPayPeriodLabel(new Date(2026, 9, 4))).toBe('October 2026')
    expect(currentPayPeriodLabel(new Date(2027, 0, 1))).toBe('January 2027')
    expect(currentPayPeriodLabel(new Date(2026, 11, 31))).toBe('December 2026')
  })
})

describe('isEmptyPayslip', () => {
  it('is true when neither side carried a line', () => {
    expect(isEmptyPayslip(splitPayslipRows([]))).toBe(true)
  })

  it('is false when either side has a line', () => {
    expect(
      isEmptyPayslip(splitPayslipRows([{ dexeord: 1, dpaycode: 'PF', damount: '10' }]))
    ).toBe(false)
  })
})
