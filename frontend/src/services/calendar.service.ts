import api from './api'
import { ENDPOINTS } from './endpoints'
import type { DataEnvelope } from '../types/api'
import type {
  CalendarEventsParams,
  CalendarEventItem,
  CalendarEvent,
} from '../types/calendar'

// Calendar API — GET /v1/calendar/events.
//
// The raw payload's column names are unconfirmed, so `normalizeEvent` maps the
// plausible spellings onto a stable view model. Rows without any recognizable
// date are dropped rather than rendered at an arbitrary position.

// Match keys case- and separator-insensitively so `startdate`, `start_date` and
// `StartDate` all resolve — the calendar payload uses lowercased run-together
// names (`startdate`, `eventtype`, `eventcolor`).
const normKey = (key: string): string => key.toLowerCase().replace(/[^a-z0-9]/g, '')

const firstString = (
  idx: Map<string, unknown>,
  keys: string[]
): string | null => {
  for (const key of keys) {
    const value = idx.get(normKey(key))
    if (typeof value === 'string' && value.trim().length > 0) return value.trim()
    if (typeof value === 'number') return String(value)
  }
  return null
}

/** Reduce an ISO datetime to its YYYY-MM-DD prefix; pass through other formats. */
const toDateOnly = (value: string): string =>
  /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : value

export const normalizeEvent = (row: CalendarEventItem): CalendarEvent | null => {
  const idx = new Map<string, unknown>()
  for (const [k, v] of Object.entries(row)) idx.set(normKey(k), v)

  const date = firstString(idx, [
    'startdate',
    'start_date',
    'event_date',
    'eventdate',
    'holiday_date',
    'date',
  ])
  if (!date) return null

  return {
    date: toDateOnly(date),
    title: firstString(idx, ['title', 'event_name', 'event_desc', 'description']) ?? 'Event',
    description: firstString(idx, ['messagetext', 'event_desc', 'description', 'remarks']) ?? '',
    type: firstString(idx, ['eventtype', 'event_type', 'type', 'category']) ?? 'Event',
    color: firstString(idx, ['eventcolor', 'color']) ?? '',
  }
}

export const calendarService = {
  /** Raw rows, exactly as the API returns them. Used by API Diagnostics. */
  eventsRaw: async (
    params: CalendarEventsParams
  ): Promise<CalendarEventItem[]> => {
    const { data } = await api.get<DataEnvelope<CalendarEventItem>>(
      ENDPOINTS.calendar.events,
      { params }
    )
    return data.data
  },

  /** Normalized rows for the calendar UI. */
  events: async (params: CalendarEventsParams): Promise<CalendarEvent[]> => {
    const rows = await calendarService.eventsRaw(params)
    return rows
      .map(normalizeEvent)
      .filter((e): e is CalendarEvent => e !== null)
  },
}
