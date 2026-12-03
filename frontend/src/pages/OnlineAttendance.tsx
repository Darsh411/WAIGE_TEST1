import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { z } from 'zod'
import { FormInput, FormSelect, FormDateField } from '../components/form'
import AttendanceCalendar from '../components/AttendanceCalendar'
import './OnlineAttendance.css'

/* ─── Validation ─── */

const coord = (label: string, max: number) =>
  z
    .string()
    .trim()
    .min(1, `${label} is required`)
    .refine((v) => /^-?\d+(\.\d+)?$/.test(v), `${label} must be a number`)
    .refine((v) => Math.abs(Number(v)) <= max, `${label} must be between -${max} and ${max}`)

const markSchema = z.object({
  attendanceDate: z.string().trim().min(1, 'Attendance date is required'),
  currentLat: coord('Current latitude', 90),
  currentLng: coord('Current longitude', 180),
})

type AttendanceErrors = Partial<
  Record<'attendanceDate' | 'workLat' | 'workLng' | 'currentLat' | 'currentLng', string>
>

/* ─── Helpers ─── */

const todayISO = (): string => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const STATS = [
  { label: 'Present Days', value: 11.0, accent: 'mint' },
  { label: 'Absent Days', value: 2.0, accent: 'rose' },
  { label: 'Leave Days', value: 1.0, accent: 'violet' },
  { label: 'Holiday', value: 1.0, accent: 'amber' },
] as const

const ATTENDANCE_TYPES = [
  { value: 'full', label: 'Full Day' },
  { value: 'half', label: 'Half Day' },
  { value: 'wfh', label: 'Work From Home' },
]

export default function OnlineAttendance() {
  const navigate = useNavigate()
  const [attendanceDate, setAttendanceDate] = useState(todayISO())
  const [attendanceType, setAttendanceType] = useState('full')
  const [workLat, setWorkLat] = useState('')
  const [workLng, setWorkLng] = useState('')
  const [currentLat, setCurrentLat] = useState('')
  const [currentLng, setCurrentLng] = useState('')
  const [errors, setErrors] = useState<AttendanceErrors>({})

  const field =
    (key: keyof AttendanceErrors, setter: (v: string) => void) => (value: string) => {
      setter(value)
      setErrors((e) => (e[key] ? { ...e, [key]: undefined } : e))
    }

  const validate = (schema: z.ZodTypeAny, data: unknown): boolean => {
    const result = schema.safeParse(data)
    if (!result.success) {
      const fieldErrors: AttendanceErrors = {}
      for (const issue of result.error.issues) {
        const key = issue.path[0] as keyof AttendanceErrors
        if (!fieldErrors[key]) fieldErrors[key] = issue.message
      }
      setErrors(fieldErrors)
      return false
    }
    setErrors({})
    return true
  }

  const handleMark = () => {
    if (validate(markSchema, { attendanceDate, currentLat, currentLng })) {
      // valid — submit attendance here
    }
  }

  return (
    <div className="online-attendance wide-page page-enter">
      <div className="view-head">
        <h1 className="view-title">Online Attendance</h1>
      </div>

      <div className="oa-stats" role="list" aria-label="Attendance summary">
        {STATS.map((s) => (
          <div key={s.label} className={`oa-stat oa-stat--${s.accent}`} role="listitem">
            <span className="oa-stat-value">{s.value.toFixed(1)}</span>
            <span className="oa-stat-label">{s.label}</span>
          </div>
        ))}
      </div>

      <div className="oa-columns">
        <section className="g-card" aria-labelledby="mark-att-heading">
          <div className="g-card-head">
            <span id="mark-att-heading" className="g-card-label">Mark Attendance</span>
          </div>
          <div className="g-card-body oa-form-body">
            <div className="oa-form-row">
              <FormDateField
                label="Date"
                value={attendanceDate}
                required
                error={errors.attendanceDate}
                onChange={field('attendanceDate', setAttendanceDate)}
              />
              <FormSelect
                label="Attendance Type"
                value={attendanceType}
                options={ATTENDANCE_TYPES}
                required
                onChange={setAttendanceType}
              />
            </div>

            <div className="oa-form-row">
              <FormInput
                label="Latitude (Work Location)"
                value={workLat}
                placeholder="e.g. 17.385044"
                error={errors.workLat}
                onChange={field('workLat', setWorkLat)}
              />
              <FormInput
                label="Longitude (Work Location)"
                value={workLng}
                placeholder="e.g. 78.486671"
                error={errors.workLng}
                onChange={field('workLng', setWorkLng)}
              />
            </div>

            <div className="oa-form-row">
              <FormInput
                label="Latitude (Current Location)"
                value={currentLat}
                placeholder="e.g. 17.385044"
                required
                error={errors.currentLat}
                onChange={field('currentLat', setCurrentLat)}
              />
              <FormInput
                label="Longitude (Current Location)"
                value={currentLng}
                placeholder="e.g. 78.486671"
                required
                error={errors.currentLng}
                onChange={field('currentLng', setCurrentLng)}
              />
            </div>

            <div className="oa-form-actions">
              <button className="cta-btn" type="button" onClick={handleMark}>
                Mark Attendance
              </button>
              <button
                className="form-btn form-btn-secondary"
                type="button"
                onClick={() => navigate('/online-attendance/regularization')}
              >
                Regularize Attendance
              </button>
            </div>
          </div>
        </section>

        <AttendanceCalendar />
      </div>
    </div>
  )
}
