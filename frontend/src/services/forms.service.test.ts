import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest'

vi.mock('./api', () => ({
  default: { get: vi.fn(), post: vi.fn() },
}))

vi.mock('./session', () => ({
  getEmployeeId: () => 'VAGPG3001',
}))

import { formsService, FORMS } from './forms.service'
import api from './api'
import { ENDPOINTS } from './endpoints'

const post = api.post as Mock

/* /v1/lookup returns option rows in whatever shape the underlying struct has,
 * so the service normalises them to {value,label}. These cases are the shapes
 * seen or plausible from the form engine; a screen should never have to care
 * which one it got. */
describe('formsService.lookup', () => {
  beforeEach(() => vi.clearAllMocks())

  it('POSTs the flat dependency map, not dc/row nesting', async () => {
    post.mockResolvedValue({ data: [] })

    await formsService.lookup(FORMS.shiftChange, 'shift_code', {
      shift_date: '2026-08-03',
    })

    expect(post).toHaveBeenCalledWith(ENDPOINTS.forms.lookup, {
      type: 'form',
      name: 'esssh',
      field: 'shift_code',
      apiParams: { shift_date: '2026-08-03' },
    })
  })

  it('reads a bare array of strings', async () => {
    post.mockResolvedValue({ data: ['WeekOff', 'NightShift:22:30-06:30'] })

    expect(await formsService.lookup('esssh', 'shift_code')).toEqual([
      { value: 'WeekOff', label: 'WeekOff' },
      { value: 'NightShift:22:30-06:30', label: 'NightShift:22:30-06:30' },
    ])
  })

  it('reads the { data: [...] } envelope the read API uses', async () => {
    post.mockResolvedValue({ data: { data: [{ value: 'A', label: 'Alpha' }] } })

    expect(await formsService.lookup('esssh', 'shift_code')).toEqual([
      { value: 'A', label: 'Alpha' },
    ])
  })

  it('maps code/description column names onto value/label', async () => {
    post.mockResolvedValue({
      data: [{ code: 'BF', description: 'Breakfast' }],
    })

    expect(await formsService.lookup('expcl', 'expsubcat')).toEqual([
      { value: 'BF', label: 'Breakfast' },
    ])
  })

  it('treats a single-column row as the value itself', async () => {
    post.mockResolvedValue({ data: [{ shift_code: 'WeekOff' }] })

    expect(await formsService.lookup('esssh', 'shift_code')).toEqual([
      { value: 'WeekOff', label: 'WeekOff' },
    ])
  })

  it('drops duplicates and blanks so a <select> has unique keys', async () => {
    post.mockResolvedValue({ data: ['A', 'A', '', '  ', 'B'] })

    expect(await formsService.lookup('esssh', 'shift_code')).toEqual([
      { value: 'A', label: 'A' },
      { value: 'B', label: 'B' },
    ])
  })

  it('returns [] for a shape it cannot read, rather than throwing', async () => {
    post.mockResolvedValue({ data: { unexpected: true } })

    expect(await formsService.lookup('esssh', 'shift_code')).toEqual([])
  })

  it('still rejects when the request itself fails', async () => {
    post.mockRejectedValue(new Error('Network Error'))

    await expect(formsService.lookup('esssh', 'shift_code')).rejects.toThrow(
      'Network Error'
    )
  })
})

describe('formsService.remove', () => {
  beforeEach(() => vi.clearAllMocks())

  it('POSTs the struct name and record id', async () => {
    post.mockResolvedValue({ data: { deleted: true } })

    const result = await formsService.remove(
      FORMS.npsDeclaration,
      '399691134388342'
    )

    expect(post).toHaveBeenCalledWith(ENDPOINTS.forms.delete, {
      type: 'form',
      name: 'npsde',
      recordid: '399691134388342',
    })
    expect(result).toEqual({ deleted: true })
  })

  it('propagates errors so a screen can show why the delete failed', async () => {
    post.mockRejectedValue(new Error('409'))

    await expect(formsService.remove('npsde', '1')).rejects.toThrow('409')
  })
})
