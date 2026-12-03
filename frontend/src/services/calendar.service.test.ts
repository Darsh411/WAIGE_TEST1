import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest'

vi.mock('./api', () => ({
  default: { get: vi.fn(), post: vi.fn() },
}))

import { calendarService, normalizeEvent } from './calendar.service'
import api from './api'
import { ENDPOINTS } from './endpoints'

const get = api.get as Mock

const envelope = <T>(items: T[]) => ({ data: { data: items } })

beforeEach(() => vi.clearAllMocks())

describe('calendarService.eventsRaw', () => {
  it('forwards the date range and returns rows untouched', async () => {
    const params = { from_date: '2026-07-01', to_date: '2026-07-31' }
    const rows = [{ event_date: '2026-07-04', title: 'Town hall' }]
    get.mockResolvedValue(envelope(rows))

    const result = await calendarService.eventsRaw(params)

    expect(get).toHaveBeenCalledWith(ENDPOINTS.calendar.events, { params })
    expect(result).toBe(rows)
  })
})

describe('normalizeEvent', () => {
  it('maps the confirmed roster columns (startdate/eventtype/eventcolor)', () => {
    expect(
      normalizeEvent({
        startdate: '2026-07-02',
        title: 'FIRSTSHIFT:06:00-15:00',
        eventtype: 'Shift',
        eventcolor: 'green',
      })
    ).toEqual({
      date: '2026-07-02',
      title: 'FIRSTSHIFT:06:00-15:00',
      description: '',
      type: 'Shift',
      color: 'green',
    })
  })

  it('maps the primary column names onto the view model', () => {
    expect(
      normalizeEvent({
        event_date: '2026-07-04',
        event_name: 'Town hall',
        event_desc: 'All hands',
        event_type: 'Meeting',
      })
    ).toEqual({
      date: '2026-07-04',
      title: 'Town hall',
      description: 'All hands',
      type: 'Meeting',
      color: '',
    })
  })

  it('accepts alternate spellings for each field', () => {
    expect(
      normalizeEvent({
        start_date: '2026-08-15',
        title: 'Independence Day',
        description: 'Public holiday',
        type: 'Holiday',
      })
    ).toEqual({
      date: '2026-08-15',
      title: 'Independence Day',
      description: 'Public holiday',
      type: 'Holiday',
      color: '',
    })
  })

  it('truncates an ISO datetime down to the date', () => {
    expect(normalizeEvent({ event_date: '2026-07-04T09:30:00Z' })?.date).toBe(
      '2026-07-04'
    )
  })

  it('falls back to defaults when only a date is present', () => {
    expect(normalizeEvent({ event_date: '2026-07-04' })).toEqual({
      date: '2026-07-04',
      title: 'Event',
      description: '',
      type: 'Event',
      color: '',
    })
  })

  it('returns null when no date column is recognizable', () => {
    expect(normalizeEvent({ title: 'Dateless' })).toBeNull()
  })
})

describe('calendarService.events', () => {
  it('normalizes rows and drops the undatable ones', async () => {
    get.mockResolvedValue(
      envelope([
        { event_date: '2026-07-04', title: 'Town hall' },
        { title: 'No date here' },
        { eventdate: '2026-07-10', event_name: 'Payday' },
      ])
    )

    const result = await calendarService.events({
      from_date: '2026-07-01',
      to_date: '2026-07-31',
    })

    expect(result).toHaveLength(2)
    expect(result.map((e) => e.date)).toEqual(['2026-07-04', '2026-07-10'])
  })
})
