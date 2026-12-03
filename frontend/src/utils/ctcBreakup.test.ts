import { describe, it, expect } from 'vitest'
import { parseCtcBreakup } from './ctcBreakup'

// Both fixtures are the real responses, copied verbatim. The two endpoints wrap
// their sections in the same `ctc_details_json` column but name the sections —
// and the columns inside them — differently, which is what this pins down.

const FLEX_BREAKUP = [
  {
    ctc_details_json: {
      ctc_details: [
        {
          prorated_ctc: 1800000,
          yearly_amount: 1800000,
          effective_date: '2026-04-01',
          monthly_amount: 150000,
        },
      ],
      fixed_retrials_salary: [
        { paycode: 'BASIC', paydesc: 'BASIC SALARY', MONTH_AMOUNT: 60000, total_payable: 720000, effective_date: '2026-04-01', nature_of_pay_DESC: 'Fixed Payroll' },
        { paycode: 'HRA', paydesc: 'HOUSE RENT ALLOWANCE', MONTH_AMOUNT: 30000, total_payable: 360000, effective_date: '2026-04-01', nature_of_pay_DESC: 'Fixed Payroll' },
        { paycode: 'CONV', paydesc: 'CONVEYANCE ALLOWANCE', MONTH_AMOUNT: 5000, total_payable: 60000, effective_date: '2026-04-01', nature_of_pay_DESC: 'Fixed Payroll' },
        { paycode: 'ERPF', paydesc: 'EMPLOYER PF', MONTH_AMOUNT: 7200, total_payable: 86400, effective_date: '2026-04-01', nature_of_pay_DESC: 'Fixed Retirals' },
      ],
      flexi_plan: [
        { paycode: 'MED', paydesc: 'MEDICAL REIMBURSEMENT', Balance_pay: 52000, LOSS_OF_PAY: 0, MONTH_AMOUNT: 5000, paycat_exeord: 10.0, total_payable: 60000, PAID_TILL_DATE: 8000, effective_date: '2026-04-01', nature_of_pay_DESC: 'Flexi Benefit Reimbursements' },
        { paycode: 'TELALL', paydesc: 'TELEPHONE ALLOWANCE', Balance_pay: 24000, LOSS_OF_PAY: 0, MONTH_AMOUNT: 2000, paycat_exeord: 34.0, total_payable: 24000, PAID_TILL_DATE: null, effective_date: '2026-04-01', nature_of_pay_DESC: 'Flexi Benefit Reimbursements' },
        { paycode: 'SPLL', paydesc: 'SPECIAL ALLOWNACE', Balance_pay: 298400, LOSS_OF_PAY: 0, MONTH_AMOUNT: 40800, paycat_exeord: 11.0, total_payable: 489600, PAID_TILL_DATE: 191200, effective_date: '2026-04-01', nature_of_pay_DESC: 'Balancing Components' },
      ],
      total_ctc_reconcil: { balance_pay: 1213600, loss_of_pay: 0, total_payable: 1800000, paid_till_date: 586400 },
      rounding_off_diff: { balance_pay: 0, loss_of_pay: 0, total_payable: 0, paid_till_date: 0 },
    },
  },
]

const CURRENT_CTC = [
  {
    ctc_details_json: {
      ctc_summary: [
        { yearly_amount: 1800000, effective_date: '2026-04-01', monthly_amount: 150000 },
      ],
      pay_elements: [
        { pay_description: 'BASIC SALARY', pay_element_type: 'Fixed Payroll', latest_annual_amount: 720000, latest_monthly_amount: 60000 },
        { pay_description: 'HOUSE RENT ALLOWANCE', pay_element_type: 'Fixed Payroll', latest_annual_amount: 360000, latest_monthly_amount: 30000 },
        { pay_description: 'CONVEYANCE ALLOWANCE', pay_element_type: 'Fixed Payroll', latest_annual_amount: 60000, latest_monthly_amount: 5000 },
        { pay_description: 'MEDICAL REIMBURSEMENT', pay_element_type: 'Flexi Benefit Reimbursements', latest_annual_amount: 72000, latest_monthly_amount: 6000 },
        { pay_description: 'EMPLOYER PF', pay_element_type: 'Fixed Retirals', latest_annual_amount: 86400, latest_monthly_amount: 7200 },
        { pay_description: 'TELEPHONE ALLOWANCE', pay_element_type: 'Flexi Benefit Reimbursements', latest_annual_amount: 24000, latest_monthly_amount: 2000 },
        { pay_description: 'SPECIAL ALLOWNACE', pay_element_type: 'Balancing Components', latest_annual_amount: 477600, latest_monthly_amount: 39800 },
      ],
    },
  },
]

describe('parseCtcBreakup — flex-breakup payload', () => {
  const b = parseCtcBreakup(FLEX_BREAKUP)!

  it('reads the CTC summary, including the prorated figure', () => {
    expect(b.summary).toEqual({
      effectiveDate: '2026-04-01',
      annualCtc: 1800000,
      monthlyAmount: 150000,
      proratedCtc: 1800000,
    })
  })

  it('keeps the API split rather than guessing from the element name', () => {
    expect(b.fixed.map((e) => e.paycode)).toEqual(['BASIC', 'HRA', 'CONV', 'ERPF'])
    expect(b.flexi).toHaveLength(3)
  })

  it('reads the SCREAMING_CASE columns alongside the lowercase ones', () => {
    const basic = b.fixed[0]
    expect(basic.description).toBe('BASIC SALARY')
    expect(basic.natureOfPay).toBe('Fixed Payroll')
    expect(basic.monthAmount).toBe(60000)
    expect(basic.totalPayable).toBe(720000)
  })

  it('orders flexi rows by paycat_exeord, not by array position', () => {
    // 10.0 MED, 11.0 SPLL, 34.0 TELALL — the API sends them 10, 34, 11.
    expect(b.flexi.map((e) => e.paycode)).toEqual(['MED', 'SPLL', 'TELALL'])
  })

  it('keeps a null PAID_TILL_DATE as null, never 0', () => {
    const tel = b.flexi.find((e) => e.paycode === 'TELALL')!
    expect(tel.paidTillDate).toBeNull()
    expect(tel.lop).toBe(0)
  })

  it('takes reconciliation from the API rather than summing rows', () => {
    expect(b.recon).toEqual({
      totalPayable: 1800000,
      lop: 0,
      paidTillDate: 586400,
      balancePayable: 1213600,
    })
    expect(b.rounding).toEqual({
      totalPayable: 0,
      lop: 0,
      paidTillDate: 0,
      balancePayable: 0,
    })
  })
})

describe('parseCtcBreakup — current-ctc payload', () => {
  const b = parseCtcBreakup(CURRENT_CTC)!

  it('reads the summary from ctc_summary, the other section name', () => {
    expect(b.summary?.annualCtc).toBe(1800000)
    expect(b.summary?.monthlyAmount).toBe(150000)
    // This endpoint sends no prorated figure.
    expect(b.summary?.proratedCtc).toBeNull()
  })

  it('reads the flat pay_elements list with its own column names', () => {
    expect(b.elements).toHaveLength(7)
    expect(b.elements[0]).toMatchObject({
      description: 'BASIC SALARY',
      natureOfPay: 'Fixed Payroll',
      totalPayable: 720000,
      monthAmount: 60000,
    })
  })

  it('has no split lists or reconciliation for this endpoint', () => {
    expect(b.fixed).toEqual([])
    expect(b.flexi).toEqual([])
    expect(b.recon).toBeNull()
  })
})

describe('parseCtcBreakup — defensive cases', () => {
  it('returns null for an empty response', () => {
    expect(parseCtcBreakup([])).toBeNull()
  })

  it('returns null for a shape it does not recognise, so the screen shows its empty state', () => {
    expect(parseCtcBreakup([{ something_else: 1 }])).toBeNull()
  })

  it('parses the sections even if they are inlined without the JSON column', () => {
    const b = parseCtcBreakup([
      { ctc_summary: [{ yearly_amount: 100 }], pay_elements: [{ pay_description: 'X' }] },
    ])
    expect(b?.elements).toHaveLength(1)
    expect(b?.summary?.annualCtc).toBe(100)
  })
})
