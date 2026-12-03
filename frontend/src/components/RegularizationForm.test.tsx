import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import RegularizationForm from './RegularizationForm'

/**
 * Regression: PopoverTimeField emits 24-hour 'HH:MM', but /execute validates
 * `intime`/`outtime` as 12-hour 'H:MM AM/PM' and rejected the post with
 * "In Time must be a valid 12-hour (H:MM AM/PM) time." The conversion happens
 * at the submit boundary, so the posted payload is what has to be asserted.
 */

const execute = vi.fn(async () => ({ docno: 'REG-1' }))

vi.mock('../services/forms.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/forms.service')>()
  return {
    ...actual,
    formsService: { execute: (...args: unknown[]) => execute(...(args as [])) },
  }
})

/* The form's <label>s aren't wired to their inputs via htmlFor, so fields are
   reached by placeholder; the two time inputs share one, In Time first. */
const setTime = (input: HTMLElement, value: string) => {
  fireEvent.focus(input)
  fireEvent.change(input, { target: { value } })
  fireEvent.blur(input)
}

const fillAndSubmit = async (inTime: string, outTime: string) => {
  render(<RegularizationForm defaults={{ fromDate: '2026-09-21', toDate: '2026-09-21' }} />)

  const [inField, outField] = screen.getAllByPlaceholderText('HH:MM AM/PM')
  setTime(inField, inTime)
  setTime(outField, outTime)

  fireEvent.change(screen.getByPlaceholderText('Reason for regularization'), {
    target: { value: 'Missed punch' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

  await waitFor(() => expect(execute).toHaveBeenCalled())
  return execute.mock.calls[0] as unknown as [string, { dc1: { row1: Record<string, string> } }]
}

describe('RegularizationForm time format', () => {
  beforeEach(() => {
    execute.mockClear()
  })

  it('posts morning and afternoon times as 12-hour H:MM AM/PM', async () => {
    const [struct, params] = await fillAndSubmit('09:30 AM', '06:00 PM')

    expect(struct).toBe('sdreg')
    expect(params.dc1.row1.intime).toBe('9:30 AM')
    expect(params.dc1.row1.outtime).toBe('6:00 PM')
  })

  it('posts noon and midnight without a zero hour', async () => {
    const [, params] = await fillAndSubmit('12:00 AM', '12:15 PM')

    expect(params.dc1.row1.intime).toBe('12:00 AM')
    expect(params.dc1.row1.outtime).toBe('12:15 PM')
  })
})
