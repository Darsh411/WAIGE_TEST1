import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest'

vi.mock('./api', () => ({
  default: { get: vi.fn(), post: vi.fn() },
}))

vi.mock('./session', () => ({
  getEmployeeId: () => '10307',
}))

import {
  attendancePunchService,
  toClockTime,
  toPunchDate,
  toPunchTime,
} from './attendance-punch.service'
import api from './api'
import { ENDPOINTS } from './endpoints'

const post = api.post as Mock
const get = api.get as Mock

describe('punch formatting', () => {
  it('converts ISO dates to DD/MM/YYYY', () => {
    expect(toPunchDate('2026-09-25')).toBe('25/09/2026')
  })

  it('converts 24-hour times to hh:mm AM/PM', () => {
    expect(toPunchTime('06:00')).toBe('06:00 AM')
    expect(toPunchTime('20:00')).toBe('08:00 PM')
    expect(toPunchTime('00:05')).toBe('12:05 AM')
    expect(toPunchTime('12:30')).toBe('12:30 PM')
    expect(toPunchTime('')).toBe('')
  })

  it("trims the read API's HH:MM:SS to HH:MM", () => {
    expect(toClockTime('14:12:00')).toBe('14:12')
    expect(toClockTime('9:05:30')).toBe('09:05')
    expect(toClockTime(null)).toBeNull()
    expect(toClockTime('')).toBeNull()
  })
})

describe('GET /v1/employees/punch-in-out — punch status', () => {
  beforeEach(() => vi.clearAllMocks())

  // The vendor's sample row, verbatim.
  const row = {
    empid: '10300',
    attendance_date: '2026-09-28',
    latitude: null,
    longitude: null,
    punch_in_date: '2026-09-28',
    punch_in_time: '14:12:00',
    punch_out_date: '2026-09-28',
    punch_out_time: '14:12:00',
    sourceid: '732650460573533',
    in_remark: null,
  }

  it('asks for the date and returns both times', async () => {
    get.mockResolvedValue({ data: { data: [row] } })

    const status = await attendancePunchService.status('2026-09-28')

    expect(get).toHaveBeenCalledWith(ENDPOINTS.employees.punchInOut, {
      params: { attendance_date: '2026-09-28' },
    })
    expect(status).toEqual({
      inTime: '14:12',
      outTime: '14:12',
      latitude: null,
      longitude: null,
    })
  })

  it('leaves the out time null until the employee punches out', async () => {
    get.mockResolvedValue({
      data: {
        data: [
          {
            ...row,
            latitude: '12.9568',
            longitude: '77.5833',
            punch_out_date: null,
            punch_out_time: null,
          },
        ],
      },
    })
    expect(await attendancePunchService.status('2026-09-28')).toEqual({
      inTime: '14:12',
      outTime: null,
      latitude: '12.9568',
      longitude: '77.5833',
    })
  })

  it('reports no punches when the date has no record', async () => {
    get.mockResolvedValue({ data: { data: [] } })
    expect(await attendancePunchService.status('2026-09-28')).toEqual({
      inTime: null,
      outTime: null,
      latitude: null,
      longitude: null,
    })
  })
})

describe('POST /v1/execute — punch in/out (tasth)', () => {
  beforeEach(() => vi.clearAllMocks())

  it('sends the documented body for a punch out', async () => {
    post.mockResolvedValue({ data: { id: 1 } })

    await attendancePunchService.punch({
      inout: 'OUT',
      date: '2026-09-25',
      inTime: '06:00',
      outTime: '20:00',
      latitude: '12.9568',
      longitude: '77.5833',
    })

    expect(post).toHaveBeenCalledWith(ENDPOINTS.forms.execute, {
      type: 'form',
      name: 'tasth',
      username: '10307',
      recordid: '0',
      apiParams: {
        dc1: {
          row1: {
            latitude: '12.9568',
            longitude: '77.5833',
            attendance_date: '25/09/2026',
            inout: 'OUT',
            intime: '06:00 AM',
            outtime: '08:00 PM',
          },
        },
      },
    })
  })

  it('leaves outtime empty on a punch in', async () => {
    post.mockResolvedValue({ data: { id: 2 } })

    await attendancePunchService.punch({
      inout: 'IN',
      date: '2026-09-25',
      inTime: '09:15',
      latitude: '12.9568',
      longitude: '77.5833',
    })

    const row = post.mock.calls[0][1].apiParams.dc1.row1
    expect(row).toMatchObject({ inout: 'IN', intime: '09:15 AM', outtime: '' })
  })
})
