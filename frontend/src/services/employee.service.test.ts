import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest'

vi.mock('./api', () => ({
  default: { get: vi.fn(), post: vi.fn() },
}))

import { employeeService } from './employee.service'
import api from './api'
import { ENDPOINTS } from './endpoints'

const get = api.get as Mock

// Wrap a payload in the standard `{ data: [...] }` envelope the API returns for
// most endpoints (reference §4.5).
const envelope = <T>(items: T[]) => ({ data: { data: items } })

beforeEach(() => vi.clearAllMocks())

describe('employeeService.reportingTo (§6.1 — bare array)', () => {
  it('calls the id-scoped path and returns the bare array unchanged', async () => {
    const rows = [{ empid: 'E2', empname: 'Bob', doj: '2020-01-01', contactno: '9' }]
    get.mockResolvedValue({ data: rows }) // this endpoint is NOT enveloped

    const result = await employeeService.reportingTo('EMP001')

    expect(get).toHaveBeenCalledWith(ENDPOINTS.employees.reportingTo('EMP001'))
    expect(result).toBe(rows)
  })
})

describe('employeeService.globalVariables (§6.2 — first item or null)', () => {
  it('returns the first envelope item', async () => {
    const globals = {
      char_employeeid: 'EMP001',
      num_branchid: 3,
      char_companycode: 'CC1',
      reqmonthyear_payperiod: '072026',
      reqmonthyear_spayperiod: '062026',
      reqyearyear_finanacialyearcode: '2026',
    }
    get.mockResolvedValue(envelope([globals]))

    const result = await employeeService.globalVariables('EMP001')

    expect(get).toHaveBeenCalledWith(ENDPOINTS.employees.globalVariables('EMP001'))
    expect(result).toEqual(globals)
  })

  it('returns null when the envelope is empty', async () => {
    get.mockResolvedValue(envelope([]))
    expect(await employeeService.globalVariables('EMP001')).toBeNull()
  })
})

describe('employeeService.ytdReport (§6.3)', () => {
  it('forwards params and returns the inner array', async () => {
    const params = {
      char_employeeid: 'EMP001',
      char_companycode: 'CC1',
      reqyearyear_finanacialyearcode: '2026',
    }
    const rows = [{ item: 'Basic', month: 'Jul', amount: 1000 }]
    get.mockResolvedValue(envelope(rows))

    const result = await employeeService.ytdReport(params)

    expect(get).toHaveBeenCalledWith(ENDPOINTS.employees.ytdReport, { params })
    expect(result).toEqual(rows)
  })
})

describe('employeeService.leaveReport / subordinateLeaveReport (§6.4, §6.5)', () => {
  it('leaveReport hits the id-scoped path and unwraps the array', async () => {
    const rows = [{ docid: 'D1', docdate: '2026-07-01' }]
    get.mockResolvedValue(envelope(rows))

    const result = await employeeService.leaveReport('EMP001')

    expect(get).toHaveBeenCalledWith(ENDPOINTS.employees.leaveReport('EMP001'))
    expect(result).toEqual(rows)
  })

  it('subordinateLeaveReport hits its own id-scoped path', async () => {
    get.mockResolvedValue(envelope([]))
    await employeeService.subordinateLeaveReport('EMP001')
    expect(get).toHaveBeenCalledWith(
      ENDPOINTS.employees.subordinateLeaveReport('EMP001')
    )
  })
})

describe('employeeService.attendanceReport (updated: date range, daily rows)', () => {
  it('forwards the date range and returns the inner array', async () => {
    const params = {
      attendance_from_date: '2026-06-01',
      attendance_to_date: '2026-06-30',
    }
    const rows = [
      { attendance_date: '01-June-2026', attendance_code: 'Absent', total_days: 30 },
    ]
    get.mockResolvedValue(envelope(rows))

    const result = await employeeService.attendanceReport(params)

    expect(get).toHaveBeenCalledWith(ENDPOINTS.employees.attendanceReport, { params })
    expect(result).toEqual(rows)
  })
})

describe('employeeService.expenseClaimReport / vehicleInformationReport (§6.7, §6.8)', () => {
  it('expenseClaimReport unwraps the array', async () => {
    const rows = [{ reqcode: 'R1', empid: 'EMP001' }]
    get.mockResolvedValue(envelope(rows))

    const result = await employeeService.expenseClaimReport('EMP001')

    expect(get).toHaveBeenCalledWith(
      ENDPOINTS.employees.expenseClaimReport('EMP001')
    )
    expect(result).toEqual(rows)
  })

  it('vehicleInformationReport unwraps the array', async () => {
    const rows = [{ empid: 'EMP001', vechile_type: 'Car' }]
    get.mockResolvedValue(envelope(rows))

    const result = await employeeService.vehicleInformationReport('EMP001')

    expect(get).toHaveBeenCalledWith(
      ENDPOINTS.employees.vehicleInformationReport('EMP001')
    )
    expect(result).toEqual(rows)
  })
})

describe('employeeService.leaveBalance (§6.9)', () => {
  it('forwards params and returns the inner array', async () => {
    const params = { char_employeeid: 'EMP001', reqdate_asondate: '2026-07-13' }
    const rows = [{ empid: 'EMP001', balance: 12 }]
    get.mockResolvedValue(envelope(rows))

    const result = await employeeService.leaveBalance(params)

    expect(get).toHaveBeenCalledWith(ENDPOINTS.employees.leaveBalance, { params })
    expect(result).toEqual(rows)
  })
})

describe('employeeService.payslip (§6.10 — earnings/deduction rows)', () => {
  const params = {
    char_companycode: 'VAG001',
    char_employeeid: '10300',
    reqmonthyear_payperiod: 'July 2025',
  }

  it('sends only the three documented params and returns the rows', async () => {
    const rows = [
      {
        aexeord: 1,
        apaycode: 'BASIC SALARY',
        aamount: '15000',
        ytdaamount: '6E+4',
        aaddordeduct: 'Add',
        dexeord: 1,
        dpaycode: 'PROVIDENT FUND',
        damount: '3480',
        ytddaamount: '13920',
        daddordeduct: 'Deduct',
      },
    ]
    get.mockResolvedValue(envelope(rows))

    const result = await employeeService.payslip(params)

    expect(get).toHaveBeenCalledWith(ENDPOINTS.employees.payslip, { params })
    expect(result).toEqual(rows)
  })

  it('returns an empty array when the envelope is empty', async () => {
    get.mockResolvedValue(envelope([]))
    expect(await employeeService.payslip(params)).toEqual([])
  })
})

describe('employeeService.currentShift (§6.11 — shift code or null)', () => {
  const params = { char_employeeid: 'EMP001', reqdate_shift_date: '2026-07-13' }

  it('returns the shift_code', async () => {
    get.mockResolvedValue(envelope([{ shift_code: 'S1' }]))

    const result = await employeeService.currentShift(params)

    expect(get).toHaveBeenCalledWith(ENDPOINTS.employees.currentShift, { params })
    expect(result).toBe('S1')
  })

  it('returns null when the envelope is empty', async () => {
    get.mockResolvedValue(envelope([]))
    expect(await employeeService.currentShift(params)).toBeNull()
  })
})

describe('employeeService.slabDetails (§6.12 — HTML string or null)', () => {
  const params = {
    char_country: 'INDIA',
    date_asondate: '2026-07-13',
    char_reportname: 'ESI Slab',
  }

  it('returns the embedded HTML string', async () => {
    get.mockResolvedValue(envelope([{ get_slab_html_mk: '<div>slab</div>' }]))

    const result = await employeeService.slabDetails(params)

    expect(get).toHaveBeenCalledWith(ENDPOINTS.employees.slabDetails, { params })
    expect(result).toBe('<div>slab</div>')
  })

  it('returns null when the envelope is empty', async () => {
    get.mockResolvedValue(envelope([]))
    expect(await employeeService.slabDetails(params)).toBeNull()
  })
})

describe('employeeService.salaryVariance (§6.13)', () => {
  it('forwards params and returns the inner array', async () => {
    const params = {
      char_companycode: 'CC1',
      reqmonthyear_spayperiod: '062026',
      reqmonthyear_payperiod: '072026',
      num_employeemainid: 42,
      num_branchid: 3,
    }
    const rows = [{ paycode: 'BASIC', empid: 'EMP001', var: 100 }]
    get.mockResolvedValue(envelope(rows))

    const result = await employeeService.salaryVariance(params)

    expect(get).toHaveBeenCalledWith(ENDPOINTS.employees.salaryVariance, { params })
    expect(result).toEqual(rows)
  })
})

// ─── Endpoints added after the v2.0 manual ───

describe('employeeService no-parameter endpoints', () => {
  it.each([
    [
      'teamMembers',
      () => employeeService.teamMembers(),
      ENDPOINTS.employees.teamMembers,
    ],
    ['news', () => employeeService.news(), ENDPOINTS.employees.news],
    [
      'homePageConfig',
      () => employeeService.homePageConfig(),
      ENDPOINTS.employees.homePageConfig,
    ],
    ['menuList', () => employeeService.menuList(), ENDPOINTS.employees.menuList],
    [
      'resignation',
      () => employeeService.resignation(),
      ENDPOINTS.employees.resignation,
    ],
    [
      'requestMasterChanges',
      () => employeeService.requestMasterChanges(),
      ENDPOINTS.employees.requestMasterChanges,
    ],
  ])('%s calls its path with no params and unwraps the envelope', async (
    _name,
    call,
    path
  ) => {
    const rows = [{ a: 1 }, { a: 2 }]
    get.mockResolvedValue(envelope(rows))

    const result = await call()

    expect(get).toHaveBeenCalledWith(path)
    expect(result).toEqual(rows)
  })
})

describe('employeeService.payrollSummary', () => {
  // The short parameter names are confirmed by a live 422 — this endpoint does
  // not use the long spellings the rest of the API does.
  it('forwards all three query parameters and unwraps the envelope', async () => {
    const params = {
      num_empmaid: 12345,
      financialyear: '2025-2026',
      compcode: 'ABC',
    }
    const rows = [
      {
        empid: 'EMP001',
        firstname: 'John Doe',
        gross: 85000,
        totded: 10750,
        netpay: 74250,
        payperiod: 'APR-2025',
      },
    ]
    get.mockResolvedValue(envelope(rows))

    const result = await employeeService.payrollSummary(params)

    expect(get).toHaveBeenCalledWith(ENDPOINTS.employees.payrollSummary, {
      params,
    })
    expect(result).toEqual(rows)
  })
})

describe('employeeService.myInvestmentDeclarations', () => {
  const params = {
    num_branchid: 1984990000001,
    reqyearyear_finanacialyearcode: '2026-2027',
    num_employeemainid: 1442110000001,
  }

  it('forwards all three query parameters and unwraps the envelope', async () => {
    const rows = [{ financial_year: '2026-2027', status: 'DECLARED' }]
    get.mockResolvedValue(envelope(rows))

    const result = await employeeService.myInvestmentDeclarations(params)

    expect(get).toHaveBeenCalledWith(
      ENDPOINTS.employees.myInvestmentDeclarations,
      { params }
    )
    expect(result).toEqual(rows)
  })

  it('returns an empty list when nothing has been declared', async () => {
    get.mockResolvedValue(envelope([]))

    expect(await employeeService.myInvestmentDeclarations(params)).toEqual([])
  })
})

// char_companycode + num_employeemainid — confirmed required by live 422s.
const scope = { char_companycode: 'ABC', num_employeemainid: 42 }

describe('employeeService company-scoped endpoints', () => {
  it.each([
    ['tasks', () => employeeService.tasks(scope), ENDPOINTS.employees.tasks],
    [
      'dashboardBanner',
      () => employeeService.dashboardBanner(scope),
      ENDPOINTS.employees.dashboardBanner,
    ],
  ])('%s forwards char_companycode and num_employeemainid', async (
    _name,
    call,
    path
  ) => {
    const rows = [{ a: 1 }]
    get.mockResolvedValue(envelope(rows))

    const result = await call()

    expect(get).toHaveBeenCalledWith(path, { params: scope })
    expect(result).toEqual(rows)
  })
})

describe('employeeService.profile (first item or null)', () => {
  it('forwards the scope params and returns the first envelope item', async () => {
    const row = { empid: 'EMP001', empname: 'Alice' }
    get.mockResolvedValue(envelope([row]))

    const result = await employeeService.profile(scope)

    expect(get).toHaveBeenCalledWith(ENDPOINTS.employees.profile, {
      params: scope,
    })
    expect(result).toEqual(row)
  })

  it('returns null when the envelope is empty', async () => {
    get.mockResolvedValue(envelope([]))
    expect(await employeeService.profile(scope)).toBeNull()
  })
})

describe('employeeService.growth', () => {
  // A live 422 confirmed both params are required.
  it('forwards the exact param names the API demands', async () => {
    const params = { char_companycode: 'ABC', num_employeemainid: 42 }
    const rows = [{ effectivedate: '2025-04-01', ctc: 1200000 }]
    get.mockResolvedValue(envelope(rows))

    const result = await employeeService.growth(params)

    expect(get).toHaveBeenCalledWith(ENDPOINTS.employees.growth, { params })
    expect(Object.keys(get.mock.calls[0][1].params).sort()).toEqual([
      'char_companycode',
      'num_employeemainid',
    ])
    expect(result).toEqual(rows)
  })
})

describe('employeeService.coworkerEvents', () => {
  // A live 422 confirmed all three params are required, with the asymmetric
  // naming below. Regression guard: these keys must reach Axios verbatim.
  it('forwards the exact param names the API demands', async () => {
    const params = {
      pbranchid: 2,
      p_month_start_date: '2026-07-01',
      pmonth_end_date: '2026-07-31',
    }
    const rows = [{ empname: 'Priya', event_type: 'Birthday' }]
    get.mockResolvedValue(envelope(rows))

    const result = await employeeService.coworkerEvents(params)

    expect(get).toHaveBeenCalledWith(ENDPOINTS.employees.coworkerEvents, {
      params,
    })
    const sent = get.mock.calls[0][1].params
    expect(Object.keys(sent).sort()).toEqual([
      'p_month_start_date',
      'pbranchid',
      'pmonth_end_date',
    ])
    expect(result).toEqual(rows)
  })
})

describe('employeeService.displayCards', () => {
  it('forwards params and sorts rows by seq_no', async () => {
    const params = { char_companycode: 'ABC', num_branchid: 2 }
    // Deliberately out of order — the service must sort by seq_no.
    get.mockResolvedValue(
      envelope([
        { seq_no: 3, card_name: 'Expense Claim', card_details: 2 },
        { seq_no: 1, card_name: 'Employee Leave Balance', card_details: 2 },
        { seq_no: 2, card_name: 'Attendance Reports', card_details: 92 },
      ])
    )

    const result = await employeeService.displayCards(params)

    expect(get).toHaveBeenCalledWith(ENDPOINTS.employees.displayCards, { params })
    expect(result.map((c) => c.seq_no)).toEqual([1, 2, 3])
  })
})

describe('employeeService.offDays', () => {
  it('forwards the date range and returns the inner array', async () => {
    const params = {
      leave_from_date: '2026-01-01',
      leave_to_date: '2026-01-31',
      num_employeemainid: 42,
      num_branchid: 3,
    }
    const rows = [
      {
        holiday_date: '2026-01-26',
        holiday_desc: 'Republic Day',
        holiday_type: 'National Holiday',
        effectivedate: '2026-01-26',
      },
    ]
    get.mockResolvedValue(envelope(rows))

    const result = await employeeService.offDays(params)

    expect(get).toHaveBeenCalledWith(ENDPOINTS.employees.offDays, { params })
    expect(result).toEqual(rows)
  })
})

describe('employeeService error propagation', () => {
  it('bubbles up rejected requests to the caller', async () => {
    get.mockRejectedValue(new Error('500'))
    await expect(employeeService.leaveReport('EMP001')).rejects.toThrow('500')
  })
})
