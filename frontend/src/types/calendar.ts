// Contracts for the Calendar API.
//
// GET /v1/calendar/events — events falling inside a date range.
//
// The vendor did not supply a sample response for this endpoint, so every
// response field is optional and alternate spellings are accepted. Inspect the
// live payload on the API Diagnostics page (/diagnostics), then tighten this
// interface once the real column names are confirmed.

// The manual documents only "a specified date range". The parameter names below
// follow the convention used by the other range-based endpoint (off-days).
// If the API rejects them, check the 422 `loc` field for the expected names.
export interface CalendarEventsParams {
  from_date: string // YYYY-MM-DD
  to_date: string // YYYY-MM-DD
}

// CONFIRMED live shape: a per-day roster row. Dates are plain YYYY-MM-DD in
// `startdate`, the kind of day is in `eventtype` ("Shift", "Week Off",
// "Shift Change") and each row carries its own `eventcolor` (a CSS colour —
// named like "green" or hex like "#FFA500"). Alternate spellings kept optional.
export interface CalendarEventItem {
  id?: number | string
  startdate?: string
  enddate?: string
  starttime?: string | null
  endtime?: string | null
  title?: string
  eventtype?: string
  eventcolor?: string
  messagetext?: string | null
  location?: string | null
  status?: string
  // Legacy / alternate spellings tolerated by the normalizer.
  event_id?: number | string
  event_date?: string
  eventdate?: string
  start_date?: string
  end_date?: string
  event_name?: string
  event_desc?: string
  description?: string
  event_type?: string
  type?: string
  [key: string]: unknown
}

/** Normalized view model the calendar UI renders, independent of column names. */
export interface CalendarEvent {
  date: string // YYYY-MM-DD
  title: string
  description: string
  type: string
  /** CSS colour supplied by the API (`eventcolor`); empty string if absent. */
  color: string
}
