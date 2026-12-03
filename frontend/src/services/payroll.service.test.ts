import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest'

vi.mock('./api', () => ({
  default: { get: vi.fn(), post: vi.fn() },
}))

import { payrollService } from './payroll.service'
import api from './api'
import { ENDPOINTS } from './endpoints'

const get = api.get as Mock

describe('payrollService.itComputation (§7.1)', () => {
  beforeEach(() => vi.clearAllMocks())

  const params = {
    char_employeeid: 'EMP001',
    reqmonthyear_payperiod: '072026',
    reqyearyear_finanacialyearcode: '2026',
  }

  it('forwards params and unwraps the envelope', async () => {
    const rows = [
      {
        empid: 'EMP001',
        empname: 'Jane',
        gross_total_income: '120000',
        taxable_income: '90000',
        total_tax: '9000',
        month_tax: '750',
        payperiod: '072026',
      },
    ]
    get.mockResolvedValue({ data: { data: rows } })

    const result = await payrollService.itComputation(params)

    expect(get).toHaveBeenCalledWith(ENDPOINTS.payroll.itComputation, { params })
    expect(result).toEqual(rows)
  })

  it('returns an empty array when there is no computation data', async () => {
    get.mockResolvedValue({ data: { data: [] } })
    expect(await payrollService.itComputation(params)).toEqual([])
  })

  it('propagates errors', async () => {
    get.mockRejectedValue(new Error('boom'))
    await expect(payrollService.itComputation(params)).rejects.toThrow('boom')
  })
})

/* The three payroll read APIs added after the manual.
 *
 * Their envelope was not published, so each goes through unwrapMany. These
 * cases pin the shapes it must survive: the standard `{data:[...]}`, a bare
 * array, and a single bare object where a list was expected. */
describe('payrollService — post-manual read APIs', () => {
  beforeEach(() => vi.clearAllMocks())

  it('analyticsPayInfo sends both params and reads the standard envelope', async () => {
    get.mockResolvedValue({ data: { data: [{ payperiod: 'July 2025' }] } })

    const rows = await payrollService.analyticsPayInfo({
      char_companycode: 'VAG001',
      num_employeemainid: 1442110000001,
    })

    expect(get).toHaveBeenCalledWith(ENDPOINTS.payroll.analyticsPayInfo, {
      params: { char_companycode: 'VAG001', num_employeemainid: 1442110000001 },
    })
    expect(rows).toEqual([{ payperiod: 'July 2025' }])
  })

  it('currentCtc sends the numeric company id, not the company code', async () => {
    get.mockResolvedValue({ data: [] })

    await payrollService.currentCtc({
      num_companyid: 1661660000000,
      num_branchid: 1662330000004,
      financial_year: '2025-2026',
      reqmonthyear_payperiod: 'July 2025',
      num_employeemainid: 1665990000000,
    })

    const [, config] = get.mock.calls[0]
    expect(get).toHaveBeenCalledWith(ENDPOINTS.payroll.currentCtc, expect.anything())
    expect(config.params).toEqual({
      num_companyid: 1661660000000,
      num_branchid: 1662330000004,
      financial_year: '2025-2026',
      reqmonthyear_payperiod: 'July 2025',
      num_employeemainid: 1665990000000,
    })
    expect(config.params).not.toHaveProperty('char_companycode')
  })

  it('currentCtc accepts a bare array', async () => {
    get.mockResolvedValue({ data: [{ annual_amount: 720000 }] })
    expect(
      await payrollService.currentCtc({
        num_companyid: 1,
        num_branchid: 2,
        financial_year: '2025-2026',
        reqmonthyear_payperiod: 'July 2025',
        num_employeemainid: 3,
      })
    ).toEqual([{ annual_amount: 720000 }])
  })

  it('flexBreakup sends BOTH company identifiers', async () => {
    get.mockResolvedValue({ data: { data: [] } })

    await payrollService.flexBreakup({
      char_companycode: 'SHRI',
      num_companyid: 1661660000000,
      num_branchid: 1662330000004,
      financial_year: '2025-2026',
      reqmonthyear_payperiod: 'July 2025',
      num_employeemainid: 1665990000000,
    })

    const [, config] = get.mock.calls[0]
    expect(config.params.char_companycode).toBe('SHRI')
    expect(config.params.num_companyid).toBe(1661660000000)
  })

  it('promotes a single bare object to a one-row list', async () => {
    get.mockResolvedValue({ data: { pay_element: 'BASIC SALARY' } })
    expect(
      await payrollService.flexBreakup({
        char_companycode: 'SHRI',
        num_companyid: 1,
        num_branchid: 2,
        financial_year: '2025-2026',
        reqmonthyear_payperiod: 'July 2025',
        num_employeemainid: 3,
      })
    ).toEqual([{ pay_element: 'BASIC SALARY' }])
  })

  it('returns [] rather than throwing when the body is unreadable', async () => {
    get.mockResolvedValue({ data: null })
    expect(
      await payrollService.analyticsPayInfo({
        char_companycode: 'VAG001',
        num_employeemainid: 1,
      })
    ).toEqual([])
  })
})
