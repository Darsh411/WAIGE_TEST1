import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useEmployee } from '../context/employee-context'
import { useApiResource } from '../hooks/useApiResource'
import { employeeService } from '../services/employee.service'
import DataState from '../components/DataState'
import { formatAmount, formatDate } from '../components/reports'
import type { ProfileItem, GrowthItem, ApiNumber } from '../types/employee'
import './MyProfile.css'
import PageLoader from '../components/PageLoader'

// Employee Profile — GET /v1/employees/profile
// Employee Growth  — GET /v1/employees/growth
//
// Both payloads use legacy column names that are not yet confirmed, so the
// normalizers below accept every plausible spelling and fall back to '—'.

/* ─── Normalizers ─── */

// Legacy payloads are wildly inconsistent about key casing and separators —
// the same column shows up as `EmpName`, `emp_name`, `EMPNAME` or `empname`
// across endpoints. Match on a normalized key (lowercased, separators stripped)
// so a casing difference can't blank the whole page.
const normKey = (key: string): string => key.toLowerCase().replace(/[^a-z0-9]/g, '')

type KeyIndex = Map<string, unknown>

const indexRow = (row: Record<string, unknown> | null): KeyIndex => {
  const idx: KeyIndex = new Map()
  if (row) {
    for (const [key, value] of Object.entries(row)) idx.set(normKey(key), value)
  }
  return idx
}

const pickString = (idx: KeyIndex, keys: string[]): string | null => {
  for (const key of keys) {
    const value = idx.get(normKey(key))
    if (typeof value === 'string' && value.trim().length > 0) return value.trim()
    if (typeof value === 'number') return String(value)
  }
  return null
}

const pickNumber = (idx: KeyIndex, keys: string[]): number | null => {
  for (const key of keys) {
    const value = idx.get(normKey(key)) as ApiNumber | undefined
    if (typeof value === 'number' && Number.isFinite(value)) return value
    if (typeof value === 'string' && value.trim() !== '') {
      const n = Number(value)
      if (Number.isFinite(n)) return n
    }
  }
  return null
}

// Columns that contain "name" but are NOT the person's name.
const NON_PERSON_NAME =
  /(company|branch|dept|department|grade|desig|design|cost|user|login|file|report|status|type|city|state|country|bank|scheme|shift)/

// Last-resort employee-name lookup: pick the first key that looks like a person
// name (`empname`, `ename`, `fullname`, a bare `name`, …) without matching the
// many *other* "name" columns. Covers legacy payloads whose name column we
// didn't anticipate, so the hero and avatar populate whatever it's called.
const pickNameLike = (idx: KeyIndex): string | null => {
  for (const [key, value] of idx) {
    if (key.includes('name') && !NON_PERSON_NAME.test(key)) {
      if (typeof value === 'string' && value.trim().length > 0) return value.trim()
    }
  }
  return null
}

const dash = (value: string | null): string => value ?? '—'

/** ISO dates get the shared DD/MM/YYYY treatment; anything else passes through. */
const formatMaybeDate = (value: string | null): string | null => {
  if (!value) return null
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? formatDate(value) : value
}

interface ProfileView {
  employeeId: string
  employeeName: string
  dob: string
  officeMail: string
  dateOfJoining: string
  companyName: string
  department: string
  designation: string
  grade: string
  costCentre: string
}

const toProfileView = (
  row: ProfileItem | null,
  fallbackId: string | null
): ProfileView => {
  const idx = indexRow(row)
  return {
    employeeId: dash(
      pickString(idx, ['empid', 'char_employeeid', 'employeeid', 'empcode']) ??
        fallbackId
    ),
    employeeName: dash(
      pickString(idx, [
        'firstname', 'empname', 'employee_name', 'ename', 'employeename', 'fullname', 'name',
      ]) ?? pickNameLike(idx)
    ),
    dob: dash(
      formatMaybeDate(pickString(idx, ['dob', 'date_of_birth', 'birthdate']))
    ),
    officeMail: dash(
      pickString(idx, ['officialemail', 'official_email', 'email', 'emailid', 'officemail'])
    ),
    dateOfJoining: dash(
      formatMaybeDate(pickString(idx, ['doj', 'date_of_joining', 'joiningdate', 'joindate']))
    ),
    companyName: dash(
      pickString(idx, [
        'companyname', 'company_name', 'compname', 'char_companyname',
        'company', 'orgname', 'organisation', 'organization',
      ])
    ),
    department: dash(pickString(idx, ['department', 'deptname', 'dept', 'departmentname'])),
    designation: dash(pickString(idx, ['designation', 'desgname', 'desig', 'designationname'])),
    grade: dash(pickString(idx, ['grade', 'gradename', 'gradecode'])),
    costCentre: dash(pickString(idx, ['costcentre', 'cost_centre', 'costcenter', 'costcentrename'])),
  }
}

interface GrowthPoint {
  /** X-axis label — the year, or the raw date when no year can be parsed. */
  label: string
  /** Salary figure driving the curve. */
  value: number
  /** Caption under the graph. */
  milestone: string
}

const toGrowthPoints = (rows: GrowthItem[]): GrowthPoint[] =>
  rows
    .map((row) => {
      const idx = indexRow(row)
      const value = pickNumber(idx, [
        'amount', 'ctc', 'annual_ctc', 'annualctc', 'gross', 'grosssalary', 'salary',
      ])
      if (value === null) return null
      // Confirmed payload carries a plain `year` column; fall back to parsing a
      // year out of a date for other backends.
      const date = pickString(idx, [
        'effectivedate', 'effective_date', 'wef', 'revisiondate', 'fromdate',
      ])
      const yearStr =
        pickString(idx, ['year', 'yr', 'financialyear', 'finyear']) ??
        date?.match(/^(\d{4})/)?.[1] ??
        null
      const paycode = pickString(idx, ['paycode', 'pay_code', 'componentcode'])
      return {
        label: yearStr ?? dash(formatMaybeDate(date)),
        value,
        // Prefer designation for the caption; append the pay component when present.
        milestone:
          pickString(idx, ['designation', 'revision_type', 'grade', 'remarks', 'reason']) ??
          (paycode ? paycode : 'Revision'),
        sortKey: yearStr ?? date ?? '',
      }
    })
    .filter((p): p is GrowthPoint & { sortKey: string } => p !== null)
    .sort((a, b) => a.sortKey.localeCompare(b.sortKey))
    .map(({ label, value, milestone }) => ({ label, value, milestone }))

/* ─── Page ─── */

export default function MyProfile() {
  const { employeeId, companyCode, employeeMainId, loading: contextLoading } =
    useEmployee()
  const [photo, setPhoto] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const {
    data: profileData,
    loading: profileLoading,
    error: profileError,
    reload: reloadProfile,
  } = useApiResource<ProfileItem | null>(
    () =>
      employeeService.profile({
        char_companycode: companyCode as string,
        num_employeemainid: employeeMainId as number,
      }),
    [companyCode, employeeMainId],
    Boolean(companyCode) && employeeMainId !== null
  )

  // Growth needs company code + EMPMAID, both from Global Variables, so it
  // waits for the employee context to resolve.
  const {
    data: growthData,
    loading: growthLoading,
    error: growthError,
    reload: reloadGrowth,
  } = useApiResource<GrowthItem[]>(
    () =>
      employeeService.growth({
        char_companycode: companyCode as string,
        num_employeemainid: employeeMainId as number,
      }),
    [companyCode, employeeMainId],
    Boolean(companyCode) && employeeMainId !== null
  )

  const profile = toProfileView(profileData, employeeId)
  const growth = toGrowthPoints(growthData ?? [])

  // Fetch the profile picture from the backend once the employee context is
  // ready. Kept out of useApiResource so a manual upload can override it
  // via setPhoto without the fetch flapping. Server is currently offline —
  // the swallowed error just leaves the avatar on initials.
  useEffect(() => {
    if (employeeMainId === null) return
    let cancelled = false
    employeeService
      .profileImage({ num_employeemainid: employeeMainId, ptype: 'profile' })
      .then((url) => {
        if (!cancelled && url) setPhoto(url)
      })
      .catch(() => {
        // File server offline (documented) — leave the avatar as initials.
      })
    return () => {
      cancelled = true
    }
  }, [employeeMainId])

  const handlePhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => setPhoto(reader.result as string)
    reader.readAsDataURL(file)
  }

  const removePhoto = () => {
    setPhoto(null)
    if (fileRef.current) fileRef.current.value = ''
  }

  // First letter of the employee's name for the avatar; fall back to the
  // Employee ID only when the name hasn't resolved.
  const avatarSource =
    profile.employeeName !== '—' ? profile.employeeName : employeeId ?? ''
  const avatarLetter = avatarSource.trim().charAt(0).toUpperCase() || 'U'

  // One loading state for the whole screen: the spinner stands in for the
  // content instead of appearing beside it.
  if (contextLoading || profileLoading) return <PageLoader />

  return (
    <div className="page-enter mp-page">
      {/* Identity row */}
      <div className="mp-identity">
        <div className="mp-avatar-col">
          <div className="mp-avatar" onClick={() => fileRef.current?.click()}>
            {photo ? (
              <img src={photo} alt="Profile" className="mp-avatar-img" />
            ) : (
              <span className="mp-initials">{avatarLetter}</span>
            )}
            <div className="mp-avatar-hover">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                <circle cx="12" cy="13" r="4" />
              </svg>
              <span>Upload</span>
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="mp-file-hidden"
              onChange={handlePhoto}
            />
          </div>
          {photo && (
            <button className="mp-remove" onClick={removePhoto}>Remove photo</button>
          )}
        </div>
        <div className="mp-hero-info">
          <h1 className="mp-name">{profile.employeeName}</h1>
          <p className="mp-desg">{profile.designation}</p>
        </div>
      </div>

      <DataState
        loading={profileLoading}
        error={profileError}
        isEmpty={!profileLoading && !profileError && !profileData}
        onRetry={reloadProfile}
        loadingText="Loading profile…"
        emptyText="No profile details found."
      />

      {/* Info sections */}
      <div className="mp-sections">
        <div className="mp-section">
          <h2 className="mp-section-title">Personal Information</h2>
          <div className="mp-fields">
            <Field label="Employee ID" value={profile.employeeId} />
            <Field label="Date of Birth" value={profile.dob} />
            <Field label="Office Email" value={profile.officeMail} wide />
          </div>
        </div>

        <div className="mp-section">
          <h2 className="mp-section-title">Employment Details</h2>
          <div className="mp-fields">
            <Field label="Date of Joining" value={profile.dateOfJoining} />
            <Field label="Company Name" value={profile.companyName} />
            <Field label="Department" value={profile.department} />
            <Field label="Designation" value={profile.designation} />
            <Field label="Grade" value={profile.grade} />
            <Field label="Cost Centre" value={profile.costCentre} />
          </div>
        </div>

        {/* Employee growth graph — sensitive salary history is blurred by
            default; a click reveals it for the rest of the session. */}
        <div className="mp-section">
          <h2 className="mp-section-title">Employee Growth</h2>
          <DataState
            loading={growthLoading}
            error={growthError}
            isEmpty={!growthLoading && !growthError && growth.length === 0}
            onRetry={reloadGrowth}
            loadingText="Loading growth history…"
            emptyText="No salary growth history found."
          />
          {!growthLoading && !growthError && growth.length > 0 && (
            <GrowthReveal>
              <GrowthGraph points={growth} />
            </GrowthReveal>
          )}
        </div>
      </div>
    </div>
  )
}

function GrowthReveal({ children }: { children: ReactNode }) {
  const [revealed, setRevealed] = useState(false)
  return (
    <div className={`mp-growth-reveal${revealed ? ' is-revealed' : ''}`}>
      <div className="mp-growth-reveal-inner">{children}</div>
      <button
        type="button"
        className="mp-growth-eye"
        onClick={() => setRevealed((v) => !v)}
        aria-label={revealed ? 'Hide growth' : 'Show growth'}
        title={revealed ? 'Hide growth' : 'Show growth'}
      >
        {revealed ? (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
            <line x1="1" y1="1" x2="23" y2="23" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
        )}
      </button>
    </div>
  )
}

function GrowthGraph({ points }: { points: GrowthPoint[] }) {
  const W = 640
  const H = 220
  const padX = 36
  const padTop = 24
  const padBottom = 44
  const plotW = W - padX * 2
  const plotH = H - padTop - padBottom

  // Scale to the data, with 10% headroom so the curve never touches the edges.
  const values = points.map((p) => p.value)
  const rawMin = Math.min(...values)
  const rawMax = Math.max(...values)
  const pad = (rawMax - rawMin) * 0.1 || Math.max(rawMax * 0.1, 1)
  const min = rawMin - pad
  const max = rawMax + pad

  const pts = points.map((g, i) => {
    const x = padX + (points.length === 1 ? plotW / 2 : (plotW * i) / (points.length - 1))
    const y = padTop + plotH * (1 - (g.value - min) / (max - min))
    return { ...g, x, y }
  })

  const linePath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ')
  const areaPath = `${linePath} L ${pts[pts.length - 1].x} ${padTop + plotH} L ${pts[0].x} ${padTop + plotH} Z`

  const first = points[0]
  const last = points[points.length - 1]
  const delta = last.value - first.value
  const growthPct =
    first.value > 0 ? Math.round((delta / first.value) * 100) : 0
  // Direction-aware so a flat or downward history doesn't show a misleading ↑.
  const dir = delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat'
  const trendArrow = dir === 'up' ? '↑' : dir === 'down' ? '↓' : '→'
  const trendText =
    dir === 'flat'
      ? `No change since ${first.label}`
      : `${trendArrow} ${Math.abs(growthPct)}% since ${first.label}`

  return (
    <div className="mp-growth">
      <div className="mp-growth-head">
        <div>
          <span className="mp-growth-score">{formatAmount(last.value)}</span>
          <span className={`mp-growth-trend mp-growth-trend--${dir}`}>
            {trendText}
          </span>
        </div>
      </div>

      <svg className="mp-growth-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Employee growth over time">
        <defs>
          <linearGradient id="mpGrowthArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--violet)" stopOpacity="0.35" />
            <stop offset="100%" stopColor="var(--violet)" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="mpGrowthLine" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="var(--violet)" />
            <stop offset="100%" stopColor="var(--mint)" />
          </linearGradient>
        </defs>

        {[0, 0.5, 1].map((f) => {
          const y = padTop + plotH * f
          return <line key={f} className="mp-growth-grid" x1={padX} y1={y} x2={W - padX} y2={y} />
        })}

        <path d={areaPath} fill="url(#mpGrowthArea)" />
        <path d={linePath} fill="none" stroke="url(#mpGrowthLine)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />

        {pts.map((p, i) => (
          <g key={`${p.label}-${i}`}>
            <circle className="mp-growth-dot" cx={p.x} cy={p.y} r="5" />
            <text className="mp-growth-val" x={p.x} y={p.y - 12} textAnchor="middle">{formatAmount(p.value)}</text>
            <text className="mp-growth-year" x={p.x} y={H - 20} textAnchor="middle">{p.label}</text>
          </g>
        ))}
      </svg>

      <div className="mp-growth-milestones">
        {points.map((g, i) => (
          <div className="mp-milestone" key={`${g.label}-${i}`}>
            <span className="mp-milestone-year">{g.label}</span>
            <span className="mp-milestone-text">{g.milestone}</span>
          </div>
        ))}
      </div>

    </div>
  )
}

function Field({ label, value, wide }: { label: string; value: string; wide?: boolean }) {
  return (
    <div className={`mp-field${wide ? ' mp-field--wide' : ''}`}>
      <span className="mp-field-label">{label}</span>
      <span className="mp-field-value">{value}</span>
    </div>
  )
}
