import api from './api'
import { ENDPOINTS } from './endpoints'
import { unwrapOne } from './envelope'
import { FORMS, formsService, headerRow } from './forms.service'
import type { ExecuteResult } from '../types/forms'
import type { PunchInOutItem } from '../types/employee'

// Punch In / Punch Out — POST /v1/execute against the `tasth` struct, and
// GET /v1/employees/punch-in-out to read back what a date already holds.
//
// Shared by the Attendance (Standard Hours) screen and the dashboard's Mark
// Attendance card, so both send the same body. Screens keep dates as ISO
// (YYYY-MM-DD) and times as 24-hour HH:MM; the write API wants DD/MM/YYYY and
// "hh:mm AM" and the read API answers HH:MM:SS, so the conversion happens here
// and nowhere else.

export type PunchType = 'IN' | 'OUT'

export interface PunchRequest {
  inout: PunchType
  /** ISO YYYY-MM-DD. */
  date: string
  /** 24-hour HH:MM. Required for both IN and OUT. */
  inTime: string
  /** 24-hour HH:MM. Required for OUT. */
  outTime?: string
  latitude: string
  longitude: string
}

/** The punches already recorded for one date — null where none was made. */
export interface PunchStatus {
  /** 24-hour HH:MM. */
  inTime: string | null
  /** 24-hour HH:MM. */
  outTime: string | null
  /** Where the punch was made, when the server recorded it. */
  latitude: string | null
  longitude: string | null
}

const pad = (n: number) => String(n).padStart(2, '0')

/** YYYY-MM-DD → DD/MM/YYYY. */
export const toPunchDate = (iso: string): string => {
  const [y, m, d] = iso.split('-')
  return `${d}/${m}/${y}`
}

/** 24-hour HH:MM → "hh:mm AM". Empty in, empty out. */
export const toPunchTime = (hhmm: string): string => {
  const m = hhmm.match(/^(\d{1,2}):(\d{2})$/)
  if (!m) return ''
  const h = Number(m[1])
  return `${pad(h % 12 || 12)}:${m[2]} ${h >= 12 ? 'PM' : 'AM'}`
}

/** The read API's "14:12:00" → 24-hour HH:MM. Null when there is no time. */
export const toClockTime = (value: string | null | undefined): string | null => {
  const m = value?.match(/^(\d{1,2}):(\d{2})/)
  return m ? `${pad(Number(m[1]))}:${m[2]}` : null
}

/** The current local time as 24-hour HH:MM. */
export const currentTime = (): string => {
  const d = new Date()
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** The current local date as YYYY-MM-DD. */
export const currentDate = (): string => {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** The device's position, six decimals — rejects with a readable message. */
export const captureLocation = () =>
  new Promise<{ lat: string; lng: string }>((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('Geolocation is not available in this browser.'))
      return
    }
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          lat: pos.coords.latitude.toFixed(6),
          lng: pos.coords.longitude.toFixed(6),
        }),
      (err) => reject(new Error(err.message || 'Unable to read location.')),
      { enableHighAccuracy: true, timeout: 10000 }
    )
  })

export const attendancePunchService = {
  /** What `date` (ISO YYYY-MM-DD) already holds; both null before any punch. */
  status: async (date: string): Promise<PunchStatus> => {
    const { data } = await api.get(ENDPOINTS.employees.punchInOut, {
      params: { attendance_date: date },
    })
    const row = unwrapOne<PunchInOutItem>(data)
    return {
      inTime: toClockTime(row?.punch_in_time),
      outTime: toClockTime(row?.punch_out_time),
      latitude: row?.latitude ?? null,
      longitude: row?.longitude ?? null,
    }
  },

  punch: (req: PunchRequest): Promise<ExecuteResult> =>
    formsService.execute(
      FORMS.attendancePunch,
      headerRow({
        latitude: req.latitude,
        longitude: req.longitude,
        attendance_date: toPunchDate(req.date),
        inout: req.inout,
        intime: toPunchTime(req.inTime),
        outtime: req.outTime ? toPunchTime(req.outTime) : '',
      })
    ),
}
