import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import LeaveRequest from './LeaveRequest'
import type { LeaveBalanceItem } from '../types/employee'

/**
 * Regression: the form showed a hardcoded balance and never sent `noofdays`,
 * so a request exceeding the real opening balance was only rejected by the
 * server ("Applied leave is more than Opening Leave") after submit. The
 * balance now comes from /employees/leave-balance and is checked up front.
 */

const balanceRow = (desc: string, opening: number): LeaveBalanceItem => ({
  empid: 'VAGPG3001',
  empname: 'Mahesh',
  leavedesc_actual: desc,
  lv_encashment: 0,
  lv_opening: opening,
  lv_accrual: 0,
  lv_taken: 0,
  balance: opening,
})

const BALANCES = [balanceRow('CASUAL LEAVES (CL)', 2), balanceRow('SICK LEAVES (SL)', 8)]

const execute = vi.fn(async () => ({ docno: 'LV-1' }))
const leaveBalance = vi.fn(async () => BALANCES)
const offDays = vi.fn(async () => [])

vi.mock('../context/employee-context', () => ({
  useEmployee: () => ({
    employeeId: 'VAGPG3001',
    employeeMainId: 1,
    branchId: 1,
    loading: false,
  }),
}))

vi.mock('../services/employee.service', () => ({
  employeeService: {
    leaveBalance: () => leaveBalance(),
    offDays: () => offDays(),
  },
}))

vi.mock('../services/forms.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/forms.service')>()
  return {
    ...actual,
    formsService: {
      execute: (...args: unknown[]) => execute(...(args as [])),
      executeWithFiles: (...args: unknown[]) => execute(...(args as [])),
    },
  }
})

/* The shared form components render <label> as a sibling of the control
   rather than wiring htmlFor, so getByLabelText cannot resolve them; the
   control is reached through the enclosing .form-field instead. */
const control = (label: string) => {
  const field = screen
    .getAllByText(new RegExp(`^${label}`))
    .map((el) => el.closest('.form-field'))
    .find(Boolean)
  if (!field) throw new Error(`No form field labelled "${label}"`)
  const el = field.querySelector('input, select, textarea')
  if (!el) throw new Error(`No control inside field "${label}"`)
  return el
}

const pick = (label: string, value: string) =>
  fireEvent.change(control(label), { target: { value } })

/* PopoverDateField's input carries DD/MM/YYYY display text and only commits
   to ISO on blur, so a date is typed the way a user would enter it. */
const pickDate = (label: string, iso: string) => {
  const [y, m, d] = iso.split('-')
  const el = control(label)
  fireEvent.change(el, { target: { value: `${d}/${m}/${y}` } })
  fireEvent.blur(el)
}

/** Fill a valid request of `toDate - fromDate + 1` days for the given type. */
const fillForm = async (leaveType: string, fromDate: string, toDate: string) => {
  render(<LeaveRequest />)
  await screen.findByText('Leave Request')

  pick('Select Leave Type', leaveType)
  pickDate('Leave From Date', fromDate)
  pick('From Session', 'full')
  pickDate('Leave To Date', toDate)

  /* Completing the range kicks off the off-days fetch, and the page swaps
     itself for a full-screen loader while it runs. Wait for the fields to
     come back before filling the rest. */
  await waitFor(() => expect(control('To Session')).toBeInTheDocument())

  pick('To Session', 'full')
  pick('Reason', 'Family function')
}

const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

describe('LeaveRequest balance handling', () => {
  beforeEach(() => {
    execute.mockClear()
    leaveBalance.mockClear()
  })

  it('shows the opening balance from the API, not a hardcoded figure', async () => {
    await fillForm('CL', '2026-06-15', '2026-06-15')

    // CL opening balance is 2 in the mocked API; the old code showed 25.00.
    await waitFor(() =>
      expect(screen.getByDisplayValue('2.00')).toBeInTheDocument()
    )
  })

  it('blocks a request longer than the opening balance before posting', async () => {
    // 4 days against a CL opening balance of 2.
    await fillForm('CL', '2026-06-15', '2026-06-18')
    await waitFor(() => expect(screen.getByDisplayValue('2.00')).toBeInTheDocument())

    submit()

    await waitFor(() =>
      expect(screen.getByText(/Only 2.00 day\(s\) available/)).toBeInTheDocument()
    )
    expect(execute).not.toHaveBeenCalled()
  })

  it('posts noofdays alongside the request when within balance', async () => {
    await fillForm('SL', '2026-06-15', '2026-06-16')
    await waitFor(() => expect(screen.getByDisplayValue('8.00')).toBeInTheDocument())

    submit()

    await waitFor(() => expect(execute).toHaveBeenCalled())
    const [struct, params] = execute.mock.calls[0] as unknown as [
      string,
      { dc1: { row1: Record<string, string> } },
    ]

    expect(struct).toBe('lvrqe')
    expect(params.dc1.row1.noofdays).toBe('2.00')
    expect(params.dc1.row1.leave_type).toBe('SICK LEAVES (SL)')
  })
})
