import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { z } from 'zod'
import {
  FormInput,
  PopoverDateField,
  PopoverTimeField,
} from '../components/form'
import AttendanceCalendar from '../components/AttendanceCalendar'
import { useEmployee } from '../context/employee-context'
import { useApiResource } from '../hooks/useApiResource'
import { employeeService } from '../services/employee.service'
import { toSubmitError } from '../services/forms.service'
import {
  attendancePunchService,
  captureLocation,
  currentDate,
  currentTime,
} from '../services/attendance-punch.service'
import './StandardHours.css'
import PageLoader from '../components/PageLoader'

/* ─── Validation ─── */

/** A punch only needs the date — location is captured by the action itself. */
const punchSchema = z.object({
  attendanceDate: z.string().trim().min(1, 'Attendance date is required'),
})

type StandardHoursErrors = Partial<Record<'attendanceDate', string>>

const greeting = () => {
  const h = new Date().getHours()
  if (h < 12) return 'Good Morning'
  if (h < 17) return 'Good Afternoon'
  return 'Good Evening'
}

export default function StandardHours() {
  const navigate = useNavigate()
  const [attendanceDate, setAttendanceDate] = useState(currentDate())
  // What this session has changed for the selected date: a location captured
  // by a punch, a time typed or punched, and which punches were made here.
  // Each is null until touched, so the server's record shows through.
  const [capturedAt, setCapturedAt] = useState<{ lat: string; lng: string } | null>(null)
  const [inEdit, setInEdit] = useState<string | null>(null)
  const [outEdit, setOutEdit] = useState<string | null>(null)
  const [punched, setPunched] = useState({ in: false, out: false })
  const [status, setStatus] = useState<{
    kind: 'idle' | 'success' | 'error'
    message: string
  }>({ kind: 'idle', message: '' })
  const [locating, setLocating] = useState(false)
  const [errors, setErrors] = useState<StandardHoursErrors>({})

  // §6.11 Current Shift — the shift assigned for the selected attendance date.
  // The live API also requires num_employeemainid (undocumented in v2.0), so we
  // hold the request until the employee context has supplied it.
  const { employeeId, employeeMainId, loading: contextLoading } = useEmployee()
  const { data: shiftCode, loading: shiftLoading } = useApiResource<string | null>(
    () =>
      employeeService.currentShift({
        char_employeeid: employeeId as string,
        reqdate_shift_date: attendanceDate,
        num_employeemainid: employeeMainId as number,
      }),
    [employeeId, employeeMainId, attendanceDate],
    Boolean(employeeId && employeeMainId && attendanceDate)
  )

  // The punches the server already holds for the selected date, so the screen
  // shows them after a refresh or a punch made from the dashboard.
  const { data: punchStatus, loading: statusLoading } = useApiResource(
    () => attendancePunchService.status(attendanceDate),
    [attendanceDate],
    Boolean(attendanceDate)
  )
  const inTime = inEdit ?? punchStatus?.inTime ?? ''
  const outTime = outEdit ?? punchStatus?.outTime ?? ''
  const latitude = capturedAt?.lat ?? punchStatus?.latitude ?? ''
  const longitude = capturedAt?.lng ?? punchStatus?.longitude ?? ''
  const punchedIn = punched.in || Boolean(punchStatus?.inTime)
  const punchedOut = punched.out || Boolean(punchStatus?.outTime)

  const validate = (schema: z.ZodTypeAny, data: unknown): boolean => {
    const result = schema.safeParse(data)
    if (!result.success) {
      const fieldErrors: StandardHoursErrors = {}
      for (const issue of result.error.issues) {
        const key = issue.path[0] as keyof StandardHoursErrors
        if (!fieldErrors[key]) fieldErrors[key] = issue.message
      }
      setErrors(fieldErrors)
      return false
    }
    setErrors({})
    return true
  }

  const onDateChange = (value: string) => {
    setAttendanceDate(value)
    // Session edits belong to the date they were made on.
    setCapturedAt(null)
    setInEdit(null)
    setOutEdit(null)
    setPunched({ in: false, out: false })
    setErrors((e) => (e.attendanceDate ? { ...e, attendanceDate: undefined } : e))
  }

  const handlePunchIn = async () => {
    if (!validate(punchSchema, { attendanceDate })) return
    setLocating(true)
    setStatus({ kind: 'idle', message: '' })
    try {
      const { lat, lng } = await captureLocation()
      const now = currentTime()
      setCapturedAt({ lat, lng })
      await attendancePunchService.punch({
        inout: 'IN',
        date: attendanceDate,
        inTime: now,
        latitude: lat,
        longitude: lng,
      })
      setInEdit(now)
      setPunched((p) => ({ ...p, in: true }))
      setStatus({ kind: 'success', message: `Punched in at ${now}.` })
    } catch (e) {
      setStatus({ kind: 'error', message: toSubmitError(e).message || 'Could not punch in.' })
    } finally {
      setLocating(false)
    }
  }

  const handlePunchOut = async () => {
    if (!inTime) {
      setStatus({ kind: 'error', message: 'Punch in first before punching out.' })
      return
    }
    if (!validate(punchSchema, { attendanceDate })) return
    setLocating(true)
    setStatus({ kind: 'idle', message: '' })
    try {
      const { lat, lng } = await captureLocation()
      const now = currentTime()
      setCapturedAt({ lat, lng })
      await attendancePunchService.punch({
        inout: 'OUT',
        date: attendanceDate,
        inTime,
        outTime: now,
        latitude: lat,
        longitude: lng,
      })
      setOutEdit(now)
      setPunched((p) => ({ ...p, out: true }))
      setStatus({ kind: 'success', message: `Punched out at ${now}.` })
    } catch (e) {
      setStatus({ kind: 'error', message: toSubmitError(e).message || 'Could not punch out.' })
    } finally {
      setLocating(false)
    }
  }

  // One loading state for the whole screen: the spinner stands in for the
  // content instead of appearing beside it.
  if (contextLoading || shiftLoading || statusLoading) return <PageLoader />

  return (
    <div className="standard-hours">
      <div className="view-head">
        <h1 className="view-title">Attendance (Standard Hours)</h1>
      </div>

      <div className="sh-card">
        <div className="sh-card-head">
          <span className="glass-card-label">
            {greeting()}, Mahesh!
          </span>
          {!shiftLoading && shiftCode && (
            <span className="sh-shift-chip">Shift {shiftCode}</span>
          )}
        </div>

        <div className="sh-card-body">
          <div className="sh-row sh-cols-3">
            <FormInput
              label="Latitude (Current Location)"
              value={latitude}
              placeholder="Captured on Punch In"
              readOnly
              required
            />
            <FormInput
              label="Longitude (Current Location)"
              value={longitude}
              placeholder="Captured on Punch In"
              readOnly
              required
            />
            <div />
          </div>

          <div className="sh-row sh-cols-3">
            <PopoverDateField
              label="Attendance Date"
              value={attendanceDate}
              required
              error={errors.attendanceDate}
              onChange={onDateChange}
            />
            <PopoverTimeField
              label="In Time"
              value={inTime}
              placeholder="HH:MM AM/PM"
              onChange={setInEdit}
            />
            <PopoverTimeField
              label="Out Time"
              value={outTime}
              placeholder="HH:MM AM/PM"
              onChange={setOutEdit}
            />
          </div>

          <div className="sh-actions">
            <button
              type="button"
              className="form-btn form-btn-secondary sh-action"
              onClick={handlePunchIn}
              disabled={locating || punchedIn}
            >
              {locating && !punchedIn ? 'Locating…' : 'Punch In'}
            </button>
            <button
              type="button"
              className="form-btn form-btn-secondary sh-action"
              onClick={handlePunchOut}
              disabled={locating || !inTime || punchedOut}
            >
              {locating && punchedIn ? 'Locating…' : 'Punch Out'}
            </button>
            <button
              type="button"
              className="form-btn form-btn-secondary sh-action"
              // The regularization page opens on the date being viewed here.
              onClick={() =>
                navigate('/time-attendance/regularization', {
                  state: { fromDate: attendanceDate },
                })
              }
            >
              Regularize
            </button>
          </div>

          {status.kind !== 'idle' && (
            <div
              className={`sh-status sh-status-${status.kind}`}
              role={status.kind === 'error' ? 'alert' : 'status'}
            >
              {status.message}
            </div>
          )}
        </div>
      </div>

      <div className="sh-calendar">
        <AttendanceCalendar />
      </div>
    </div>
  )
}
