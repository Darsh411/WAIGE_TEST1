import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import AppIcon, { type AppIconName } from '../components/AppIcon'
import { useWeather } from '../hooks/useWeather'
import { useEmployee } from '../context/employee-context'
import { useAppConfig } from '../context/app-config-context'
import { useApiResource } from '../hooks/useApiResource'
import { employeeService } from '../services/employee.service'
import { calendarService } from '../services/calendar.service'
import { toSubmitError } from '../services/forms.service'
import {
  attendancePunchService,
  captureLocation,
  currentDate,
  currentTime,
  toPunchTime,
  type PunchType,
} from '../services/attendance-punch.service'
import { formatDate, formatMonthLong } from '../components/reports'
import DataState from '../components/DataState'
import MoodWidget from '../components/MoodWidget'
import PageLoader from '../components/PageLoader'
import { employeeInitials } from '../data/employee'
import {
  pickNumber,
  pickString as pickApiString,
  shortMonthOf,
  toIsoPeriod,
} from '../utils/apiFields'
import type {
  TaskItem,
  CoworkerEventItem,
  DashboardBannerItem,
  DisplayCardItem,
  NewsItem,
  OffDayItem,
  PayrollSummaryItem,
} from '../types/employee'
import type { CalendarEvent } from '../types/calendar'
import './Dashboard.css'

/* ─── Data ─── */

/** How many months the pay chart shows, newest last. */
const PAY_MONTHS = 6

/** Card-row edge auto-scroll: each end's hot zone as a share of the row's
 *  width, and the scroll speed in px per frame at its inner boundary / edge. */
const EDGE_ZONE = 0.15
const EDGE_MIN_SPEED = 2
const EDGE_MAX_SPEED = 14

const BAR_COLORS = [
  'rgba(167,139,250,0.3)',
  'rgba(244,114,182,0.25)',
  'rgba(56,189,248,0.3)',
  'rgba(251,191,36,0.3)',
  'rgba(163,230,53,0.25)',
  '',
]

const LEAVES = [
  { type: 'Casual', used: 3, total: 12, color: 'var(--mint)' },
  { type: 'Sick', used: 1, total: 8, color: 'var(--amber)' },
  { type: 'Earned', used: 2, total: 15, color: 'var(--violet)' },
]
const LEAVE_LEFT = LEAVES.reduce((s, l) => s + (l.total - l.used), 0)
const ATT_PCT = 94
const WORKING_DAYS = 22
const DAYS_DONE = 19
const ONTIME = 17
const PENDING_CLAIMS = 2

// The attendance week strip and the month modal are driven by the shift
// calendar (GET /v1/calendar/events). Small date helpers for both.
const isoOf = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const DOW_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

type Urgency = 'warn' | 'info' | 'rose'
type Hue = 'rose' | 'violet' | 'mint' | 'amber'

const FUN_FACTS: { icon: AppIconName; title: string; body: string }[] = [
  { icon: 'lightbulb', title: 'Did you know?', body: 'You saved 12% more tax this year compared to last year. Keep it up!' },
  { icon: 'target', title: 'Attendance star!', body: 'You have been on time for 17 consecutive days. That is the best in your team!' },
  { icon: 'eco', title: 'Eco tip', body: 'By opting for e-payslips, our company saved 2,400 sheets of paper this month.' },
  { icon: 'dumbbell', title: 'Great going!', body: 'Your leave balance is healthy. Plan a well-deserved vacation!' },
]

// Extra quick-link cards revealed by horizontal scroll. `cardKey` ties a link to
// its display-cards entry so the backend can hide it; links without one always
// render.
const QUICK_LINKS: {
  icon: AppIconName
  label: string
  hint: string
  accent: string
  path: string
  cardKey?: string
}[] = [
  { icon: 'file-bar-chart', label: 'IT Computation', hint: 'FY 2025–26', accent: 'violet', path: '/payroll-reports/it-computation' },
  { icon: 'trending-up', label: 'YTD Report', hint: 'Apr–Jun', accent: 'mint', path: '/payroll-reports/ytd-report', cardKey: 'YTD Report' },
  { icon: 'car', label: 'Vehicle Info', hint: 'Reimbursement', accent: 'sky', path: '/payroll/vehicle-information' },
  // 'Leave Balance' tile removed — the Employee Leave Balance card below
  // already covers the same jump (feedback: 'Leave balance news card has
  // been repeated on homepage').
]


const inr = (n: number) => n.toLocaleString('en-IN')

/** Local-time YYYY-MM-DD — avoids the UTC shift that toISOString() introduces. */
const isoDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** First and last day of the current month, for the coworker-events window. */
const monthStartIso = () => {
  const d = new Date()
  return isoDate(new Date(d.getFullYear(), d.getMonth(), 1))
}
const monthEndIso = () => {
  const d = new Date()
  return isoDate(new Date(d.getFullYear(), d.getMonth() + 1, 0))
}

/* ─── API normalizers ───
 *
 * tasks / coworker-events / dashboard-banner have unconfirmed payload shapes
 * (see types/employee.ts), so each field is read through a list of plausible
 * column names. news and display-cards are vendor-documented and read directly.
 */

// Match keys case- and separator-insensitively so `Task Name`, `task_name` and
// `TASKNAME` all resolve — legacy payloads are wildly inconsistent about casing.
const normKey = (key: string): string => key.toLowerCase().replace(/[^a-z0-9]/g, '')

const pickString = (
  row: Record<string, unknown>,
  keys: string[]
): string | null => {
  const idx = new Map<string, unknown>()
  for (const [k, v] of Object.entries(row)) idx.set(normKey(k), v)
  for (const key of keys) {
    const value = idx.get(normKey(key))
    if (typeof value === 'string' && value.trim().length > 0) return value.trim()
    if (typeof value === 'number') return String(value)
  }
  return null
}

/** ISO date → DD/MM/YYYY; anything else passes through unchanged. */
const prettyDate = (value: string | null): string => {
  if (!value) return ''
  const iso = value.slice(0, 10)
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) ? formatDate(iso) : value
}

/** Days from today to `iso`; null when unparseable. Negative means overdue. */
const daysUntil = (iso: string | null): number | null => {
  if (!iso) return null
  const target = new Date(iso.slice(0, 10))
  if (Number.isNaN(target.getTime())) return null
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  target.setHours(0, 0, 0, 0)
  return Math.round((target.getTime() - today.getTime()) / 86400000)
}

/* ─── Net take-home ───
 *
 * GET /employees/payroll-summary, the same endpoint behind the Pay Slip table.
 * Every figure in the pay card — the amount, the month it belongs to, the trend
 * and the bars — comes from it; nothing here is a placeholder.
 */
interface PayMonth {
  /** 'YYYY-MM', for ordering. */
  period: string
  /** 'Jun' — the bar label. */
  label: string
  net: number
}

const toPayMonths = (rows: PayrollSummaryItem[]): PayMonth[] =>
  rows
    .map((row) => {
      const period = toIsoPeriod(
        pickApiString(row, ['payperiod', 'pay_period', 'period', 'month'])
      )
      const net = pickNumber(row, ['netpay', 'anetpay', 'net_pay', 'net_salary'])
      return period && net !== null
        ? { period, label: shortMonthOf(period), net }
        : null
    })
    .filter((m): m is PayMonth => m !== null)
    // Oldest first: the chart reads left to right, ending on the latest month.
    .sort((a, b) => a.period.localeCompare(b.period))

interface TodoView {
  text: string
  due: string
  u: Urgency
  icon: AppIconName
  done: boolean
  /** Status as the API worded it, e.g. 'Completed' — shown on the row. */
  status: string
  link: string | null
}

/** Words that mean the task is finished, whichever status column carries them. */
const DONE_STATUS = /^(completed|complete|closed|approved|done|processed)$/

const toTodos = (rows: TaskItem[]): TodoView[] =>
  rows.map((row) => {
    const due = pickString(row, ['duedate', 'due_date', 'target_date'])
    const left = daysUntil(due)
    // The live payload carries `cstatus` ('Completed') and `taskstatus`
    // ('made'). Reading only `status` meant every row looked unfinished, so
    // completed work was counted and labelled as pending.
    const status =
      pickString(row, ['cstatus', 'taskstatus', 'status', 'task_status']) ?? ''
    const done = DONE_STATUS.test(status.trim().toLowerCase())
    const priority = (pickString(row, ['priority']) ?? '').toLowerCase()

    // Overdue or high priority reads rose; due within a week reads warn.
    // A finished task is never urgent.
    const urgency: Urgency = done
      ? 'info'
      : (left !== null && left < 0) || priority === 'high'
        ? 'rose'
        : left !== null && left <= 7
          ? 'warn'
          : 'info'

    return {
      text:
        pickString(row, ['task_name', 'task_desc', 'description', 'docid']) ??
        'Task',
      due: prettyDate(due),
      u: urgency,
      icon: done ? 'check-circle' : urgency === 'rose' ? 'shield-alert' : urgency === 'warn' ? 'pin' : 'list',
      done,
      status,
      link: pickString(row, ['link', 'url']),
    }
  })

type PersonKind = 'birthday' | 'anniversary' | 'other'

interface PersonView {
  name: string
  event: string
  /** Cake for a birthday, confetti for an anniversary. */
  icon: AppIconName
  date: string
  initials: string
  hue: Hue
  kind: PersonKind
  /** Anniversary year — 1, 2, 3, … — surfaced so the UI can highlight it. */
  years: number | null
}

const HUES: Hue[] = ['rose', 'violet', 'mint', 'amber']

/** '1' → 'st', '22' → 'nd' — English ordinal suffix only. */
const ordinalSuffix = (n: number): string => {
  const s = ['th', 'st', 'nd', 'rd']
  const v = n % 100
  return s[(v - 20) % 10] || s[v] || s[0]
}

/** '1' → '1st', '22' → '22nd' — English ordinal. */
const ordinal = (n: number): string => `${n}${ordinalSuffix(n)}`

/** Pull the year out of the anniversary message ("1st work anniversary" → 1). */
const yearsFromMessage = (msg: string | null): number | null => {
  if (!msg) return null
  const m = msg.match(/(\d+)\s*(?:st|nd|rd|th)?\b/i)
  const n = m ? Number(m[1]) : NaN
  return Number.isFinite(n) && n > 0 ? n : null
}

const toPeople = (rows: CoworkerEventItem[]): PersonView[] =>
  rows.map((row, i) => {
    const name = pickString(row, ['empname', 'employee_name', 'name']) ?? 'Coworker'
    // The live payload names this column `event` ('BIRTHDAY' / 'ANNIVERSARY').
    // It was missing from this list, so every row fell through to "Birthday" —
    // anniversaries included.
    const rawType = pickString(row, ['event', 'event_type', 'eventtype', 'type']) ?? ''
    // Year: prefer an explicit years/no_of_years column when present, otherwise
    // parse the human message ('1st work anniversary', '2nd work anniversary').
    const message = pickString(row, ['message', 'msg', 'text'])
    const yearsRaw = pickString(row, ['years', 'no_of_years', 'yearscompleted'])
    const yearsNum = yearsRaw ? Number(yearsRaw) : NaN
    const years =
      (Number.isFinite(yearsNum) && yearsNum > 0 ? yearsNum : null) ??
      yearsFromMessage(message)
    const isAnniversary = /anniv|work/i.test(rawType) || /anniv/i.test(message ?? '')
    const isBirthday = /birth|bday|dob/i.test(rawType)
    const kind: PersonKind = isAnniversary
      ? 'anniversary'
      : isBirthday
        ? 'birthday'
        : 'other'

    return {
      name,
      event: isAnniversary
        ? `${years ? `${ordinal(years)} ` : ''}Work Anniversary`
        : isBirthday
          ? 'Birthday'
          : // An unrecognised type is shown as sent rather than guessed at.
            rawType || 'Celebration',
      icon: isAnniversary ? 'party' : isBirthday ? 'cake' : 'gift',
      date: prettyDate(pickString(row, ['event_date', 'eventdate', 'dob', 'doj'])),
      initials: employeeInitials(name),
      hue: HUES[i % HUES.length],
      kind,
      years,
    }
  })

/**
 * True for values that are plainly a record identifier — '10300', 'EMP-42' —
 * rather than something worth showing as a heading.
 */
const looksLikeId = (value: string): boolean =>
  /^[a-z]{0,8}[-_]?\d{2,}$/i.test(value.trim())

/**
 * First candidate that reads as a human label, skipping bare ids. The banner
 * and news endpoints put a record id in their title column on some rows, and
 * '10300' above a message helps nobody — fall through to the next name-ish
 * column instead.
 */
const pickLabel = (
  row: Record<string, unknown>,
  keys: string[],
  /** The signed-in employee id — never a title, whatever column it lands in. */
  skip?: string | null
): string | null => {
  const blocked = skip?.trim().toLowerCase()
  for (const key of keys) {
    const value = pickString(row, [key])
    if (!value || looksLikeId(value)) continue
    if (blocked && value.trim().toLowerCase() === blocked) continue
    return value
  }
  return null
}

/**
 * Drops an employee/record id the API prefixes onto message text — '10300 Every
 * setback is a setup for a comeback' reads as the message alone. Only strips
 * when real text follows, so a message that legitimately opens with a number
 * ('2 leave requests approved') is left alone.
 */
const stripLeadingId = (text: string): string => {
  const stripped = text.replace(
    /^\s*[A-Za-z]{0,4}[-_ ]?\d{3,}\s*[-–—:·|,]?\s+/,
    ''
  )
  return /^[A-Za-z]/.test(stripped) ? stripped : text
}

interface BannerView {
  icon: AppIconName
  title: string
  message: string
  link: string | null
}

const toBanners = (
  rows: DashboardBannerItem[],
  employeeId: string | null
): BannerView[] =>
  rows.map((row) => {
    const message = stripLeadingId(
      pickLabel(
        row,
        ['subtitle', 'banner_desc', 'description', 'message'],
        employeeId
      ) ?? ''
    )
    const title = pickLabel(
      row,
      ['title', 'banner_title', 'banner_name', 'name', 'heading', 'subject'],
      employeeId
    )

    return {
      icon: /alert|emergency|warn/i.test(pickString(row, ['banner_type', 'type']) ?? '')
        ? 'shield-alert'
        : 'megaphone',
      // With no usable title the message carries the card on its own, rather
      // than sitting under a meaningless id.
      title: title ?? (message ? '' : 'Announcement'),
      message,
      link: pickString(row, ['link', 'url']),
    }
  })

interface NewsView {
  title: string
  subtitle: string
  date: string
  link: string | null
}

const toNews = (rows: NewsItem[], employeeId: string | null): NewsView[] =>
  rows.map((row) => {
    const raw = row as unknown as Record<string, unknown>
    const subtitle = stripLeadingId(
      pickLabel(
        raw,
        ['subtitle', 'news_desc', 'description', 'message', 'body'],
        employeeId
      ) ?? ''
    )
    // Same story as the banner: prefer a readable headline, and fall back to
    // the body text before ever showing the record id.
    const title =
      pickLabel(
        raw,
        ['title', 'news_title', 'heading', 'subject', 'name'],
        employeeId
      ) ??
      subtitle ??
      'Update'

    return {
      title,
      // Don't repeat the text when it was promoted to the headline.
      subtitle: title === subtitle ? '' : subtitle,
      date: prettyDate(pickString(raw, ['modifiedon', 'modified_on', 'news_date', 'date'])),
      link: pickString(raw, ['link', 'url']),
    }
  })

/* ─── Display-card visibility ───
 *
 * GET /employees/display-cards returns { seq_no, card_name, card_details }.
 * The vendor states card_details "determines whether the card should be
 * displayed or hidden according to agreed business rules" but has not published
 * the rule itself. Until it is confirmed, the rule applied here is:
 *
 *   visible = the card is present in the response AND card_details !== 0
 *
 * If the real rule differs, change ONLY `isDisplayCardOn` below.
 * A failed/empty response falls back to showing every card, so a backend
 * outage degrades to the previous always-on behaviour rather than a blank page.
 */
const isDisplayCardOn = (card: DisplayCardItem): boolean =>
  Number(card.card_details) !== 0

/** Maps each dashboard card to the `card_name` the backend uses for it. */
const CARD_KEYS = {
  leaveBalance: 'Employee Leave Balance',
  attendance: 'Attendance Reports',
  expenseClaim: 'Expense Claim',
  ytdReport: 'YTD Report',
} as const

/* ─── Home page configuration ───
 *
 * GET /employees/home-page-config returns one row per home-page component with
 * `hidden` = 'T' | 'F'. These are the nine `cards` values the live API sends,
 * matched case- and separator-insensitively.
 *
 * Two of them are misspelled at source ('Aleart', 'Calander'); the corrected
 * spellings are listed alongside so nothing breaks if the backend fixes them.
 * Any name the API doesn't send is simply never hidden.
 */
const HOME_CARDS = {
  welcome: ['Welcome Card'],
  alert: ['Aleart', 'Alert'],
  announcement: ['Announcement Cards'],
  homeCards: ['Home Cards'],
  netPay: ['Net take-home'],
  news: ['News Cards'],
  todo: ['To Do List'],
  calendar: ['Calander', 'Calendar'],
  celebrations: ['Celebration Cards'],
} as const

/* ─── Count-up hook ─── */

function useCountUp(target: number, duration: number): number {
  const [val, setVal] = useState(0)
  useEffect(() => {
    let raf = 0
    const start = performance.now()
    const tick = (now: number) => {
      const t = Math.min((now - start) / duration, 1)
      const eased = 1 - Math.pow(1 - t, 3)
      setVal(Math.round(eased * target))
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, duration])
  return val
}

/* ─── Component ─── */

export default function Dashboard() {
  const { weather } = useWeather()
  const navigate = useNavigate()
  const {
    employeeId,
    companyCode,
    branchId,
    employeeMainId,
    financialYear,
    loading: contextLoading,
  } = useEmployee()
  // Home page configuration — hides whichever cards the backend marks hidden.
  const { isCardVisible, cardsLoading } = useAppConfig()
  const [factIdx, setFactIdx] = useState(1)
  const fact = FUN_FACTS[factIdx]

  const [showSalary, setShowSalary] = useState(false)
  const [showAllDone, setShowAllDone] = useState(false)
  // Which homepage section is currently expanded to fullscreen — null when
  // closed. Keys are stable strings so the buttons can toggle cleanly.
  const [fullscreen, setFullscreen] = useState<
    'birthdays' | 'anniversaries' | 'todo' | 'news' | null
  >(null)
  // Today's punches as the server holds them, so the card survives a refresh
  // or a punch made elsewhere. A punch made here lands in `punchedIn` /
  // `punchedOut` and takes precedence over the fetched value.
  const { data: punchStatus, loading: punchStatusLoading } = useApiResource(
    () => attendancePunchService.status(currentDate()),
    []
  )
  const [punchedIn, setPunchedIn] = useState<string | null>(null)
  const [punchedOut, setPunchedOut] = useState<string | null>(null)
  const checkIn = punchedIn ?? punchStatus?.inTime ?? null
  const checkOut = punchedOut ?? punchStatus?.outTime ?? null
  // The punch in flight (locating + submitting), and the last punch failure.
  const [punching, setPunching] = useState<PunchType | null>(null)
  const [punchError, setPunchError] = useState<string | null>(null)

  // Check-in / Check-out post to the same `tasth` punch API as the Attendance
  // screen. Times are held as 24-hour HH:MM and only formatted for display.
  const handlePunch = async (inout: PunchType) => {
    setPunching(inout)
    setPunchError(null)
    try {
      const { lat, lng } = await captureLocation()
      const now = currentTime()
      await attendancePunchService.punch({
        inout,
        date: currentDate(),
        inTime: inout === 'IN' ? now : (checkIn as string),
        outTime: inout === 'OUT' ? now : undefined,
        latitude: lat,
        longitude: lng,
      })
      if (inout === 'IN') setPunchedIn(now)
      else setPunchedOut(now)
    } catch (e) {
      setPunchError(toSubmitError(e).message || `Could not check ${inout === 'IN' ? 'in' : 'out'}.`)
    } finally {
      setPunching(null)
    }
  }
  // No punching while one is in flight or before today's status is known.
  const punchBusy = punching !== null || punchStatusLoading
  const [dismissedBanner, setDismissedBanner] = useState(false)

  /* ─── API data ─── */

  // Company code + EMPMAID are required by tasks, dashboard-banner and several
  // other endpoints. Both arrive with the employee context.
  const scopeReady = Boolean(companyCode) && employeeMainId !== null
  const scope = {
    char_companycode: companyCode as string,
    num_employeemainid: employeeMainId as number,
  }

  // Employee Tasks / To-Do List
  const { data: taskData, loading: tasksLoading } = useApiResource<TaskItem[]>(
    () => employeeService.tasks(scope),
    [companyCode, employeeMainId],
    scopeReady
  )

  // Coworker Events (birthdays / work anniversaries) for the current month.
  // Requires the branch id, so it waits for the employee context.
  const { data: eventData, loading: eventsLoading } = useApiResource<CoworkerEventItem[]>(
    () =>
      employeeService.coworkerEvents({
        pbranchid: branchId as number,
        p_month_start_date: monthStartIso(),
        pmonth_end_date: monthEndIso(),
      }),
    [branchId],
    branchId !== null
  )

  // Dashboard Banner
  const { data: bannerData } = useApiResource<DashboardBannerItem[]>(
    () => employeeService.dashboardBanner(scope),
    [companyCode, employeeMainId],
    scopeReady
  )

  // ESS News — drives the notification ticker
  const { data: newsData } = useApiResource<NewsItem[]>(
    () => employeeService.news(),
    []
  )

  // Payroll summary — drives the Net take-home card. Same endpoint as the Pay
  // Slip table, scoped to the context's financial year.
  const { data: payData } = useApiResource<PayrollSummaryItem[]>(
    () =>
      employeeService.payrollSummary({
        num_empmaid: employeeMainId as number,
        financialyear: financialYear as string,
        compcode: companyCode as string,
      }),
    [employeeMainId, financialYear, companyCode],
    Boolean(employeeMainId !== null && financialYear && companyCode)
  )

  // Display Card List — decides which cards render. Needs company + branch
  // from the employee context, so it waits for those to resolve.
  const { data: cardData } = useApiResource<DisplayCardItem[]>(
    () =>
      employeeService.displayCards({
        char_companycode: companyCode as string,
        num_branchid: branchId as number,
      }),
    [companyCode, branchId],
    Boolean(companyCode && branchId !== null)
  )

  // Shift roster for the attendance week strip + month modal.
  // Range spans this week and this month (the week can spill into last month).
  const shiftToday = new Date()
  const shiftMonthStart = new Date(shiftToday.getFullYear(), shiftToday.getMonth(), 1)
  const shiftMonthEnd = new Date(shiftToday.getFullYear(), shiftToday.getMonth() + 1, 0)
  const shiftDow = shiftToday.getDay()
  const shiftWeekStart = new Date(
    shiftToday.getFullYear(),
    shiftToday.getMonth(),
    shiftToday.getDate() + (shiftDow === 0 ? -6 : 1 - shiftDow)
  )
  const shiftWeekEnd = new Date(
    shiftWeekStart.getFullYear(),
    shiftWeekStart.getMonth(),
    shiftWeekStart.getDate() + 6
  )
  const shiftRangeStart = isoOf(shiftWeekStart < shiftMonthStart ? shiftWeekStart : shiftMonthStart)
  const shiftRangeEnd = isoOf(shiftWeekEnd > shiftMonthEnd ? shiftWeekEnd : shiftMonthEnd)

  const { data: shiftData, loading: shiftsLoading } = useApiResource<CalendarEvent[]>(
    () => calendarService.events({ from_date: shiftRangeStart, to_date: shiftRangeEnd }),
    [shiftRangeStart, shiftRangeEnd]
  )
  // Off days / public holidays for the current month — drives the "Today is a
  // Holiday" banner. Needs branch id + EMPMAID from the employee context.
  const { data: offDaysData } = useApiResource<OffDayItem[]>(
    () =>
      employeeService.offDays({
        leave_from_date: isoOf(shiftMonthStart),
        leave_to_date: isoOf(shiftMonthEnd),
        num_employeemainid: employeeMainId as number,
        num_branchid: branchId as number,
      }),
    [employeeMainId, branchId],
    employeeMainId !== null && branchId !== null
  )

  const shiftByDate = (shiftData ?? []).reduce<Record<string, CalendarEvent>>(
    (acc, e) => {
      acc[e.date] ??= e
      return acc
    },
    {}
  )
  const weekDays = Array.from({ length: 7 }, (_, i) =>
    new Date(shiftWeekStart.getFullYear(), shiftWeekStart.getMonth(), shiftWeekStart.getDate() + i)
  )
  // Distinct shift types + their colour, for the legend.
  const shiftLegend = Array.from(
    (shiftData ?? [])
      .reduce<Map<string, string>>((m, e) => {
        if (e.type && !m.has(e.type)) m.set(e.type, e.color)
        return m
      }, new Map())
      .entries()
  ).map(([type, color]) => ({ type, color }))

  /* A resource gated on the employee context reports loading=false until its
   * params exist, so a bare `loading` check paints the empty state first and
   * the spinner second. Treat "waiting for the context" as loading too — and
   * stop once the context settles, so a context that never resolves a branch
   * shows the empty state rather than spinning forever. */
  const tasksPending = tasksLoading || (contextLoading && !scopeReady)
  const eventsPending = eventsLoading || (contextLoading && branchId === null)

  // Read-only API: `done` reflects the task's own status (completed/closed/
  // approved). There is no write endpoint, so tasks aren't tickable here.
  const todos = toTodos(taskData ?? [])
  const people = toPeople(eventData ?? [])
  const banners = toBanners(bannerData ?? [], employeeId)
  const news = toNews(newsData ?? [], employeeId)

  // Until display-cards responds (or if it errors), every card stays visible.
  // card_name is matched case/separator-insensitively against CARD_KEYS.
  const visibleCards = cardData
    ? new Set(cardData.filter(isDisplayCardOn).map((c) => normKey(c.card_name)))
    : null
  // A card must clear both gates: display-cards (which cards exist for this
  // company/branch) and home-page-config (which the employee has hidden).
  const showCard = (name: string) =>
    (visibleCards === null || visibleCards.has(normKey(name))) && isCardVisible(name)

  const cardsRef = useRef<HTMLDivElement>(null)
  const scrollCards = (dir: number) => {
    cardsRef.current?.scrollBy({ left: dir * 240, behavior: 'smooth' })
  }

  /**
   * Edge auto-scroll: holding the cursor near either end of the card row keeps
   * scrolling that way, faster the closer it is to the edge, until the row's
   * end is reached or the cursor moves away.
   *
   * Driven frame by frame from a float position, with snapping and smooth
   * scrolling switched off while it runs. The previous hover-to-reveal nudge
   * used smooth `scrollBy` against `scroll-snap`, and the two fought: a
   * leftward nudge landed on a snap point and barely moved, so left scrolling
   * felt unreliable while right scrolling overshot.
   */
  const edge = useRef({ speed: 0, pos: 0, frame: null as number | null })

  const stopEdgeScroll = () => {
    const state = edge.current
    state.speed = 0
    if (state.frame !== null) cancelAnimationFrame(state.frame)
    state.frame = null
    cardsRef.current?.classList.remove('is-edge-scrolling')
  }

  const edgeStep = () => {
    const strip = cardsRef.current
    const state = edge.current
    if (!strip || state.speed === 0) return stopEdgeScroll()
    const max = strip.scrollWidth - strip.clientWidth
    state.pos = Math.min(max, Math.max(0, state.pos + state.speed))
    strip.scrollLeft = state.pos
    const atEnd = state.speed < 0 ? state.pos <= 0 : state.pos >= max
    if (atEnd) return stopEdgeScroll()
    state.frame = requestAnimationFrame(edgeStep)
  }

  const onCardsMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    const strip = cardsRef.current
    if (!strip) return
    // Respect a user who has asked the OS for less motion.
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const box = strip.getBoundingClientRect()
    const zone = Math.max(56, box.width * EDGE_ZONE)
    const fromLeft = e.clientX - box.left
    const fromRight = box.right - e.clientX
    // 0 at the zone's inner boundary, 1 at the edge itself.
    const depth = (d: number) => Math.min(1, Math.max(0, 1 - d / zone))
    const speed =
      fromLeft < zone
        ? -(EDGE_MIN_SPEED + (EDGE_MAX_SPEED - EDGE_MIN_SPEED) * depth(fromLeft))
        : fromRight < zone
          ? EDGE_MIN_SPEED + (EDGE_MAX_SPEED - EDGE_MIN_SPEED) * depth(fromRight)
          : 0

    const state = edge.current
    const max = strip.scrollWidth - strip.clientWidth
    const blocked = (speed < 0 && strip.scrollLeft <= 0) || (speed > 0 && strip.scrollLeft >= max)
    if (speed === 0 || blocked) return stopEdgeScroll()

    state.speed = speed
    if (state.frame === null) {
      state.pos = strip.scrollLeft
      strip.classList.add('is-edge-scrolling')
      state.frame = requestAnimationFrame(edgeStep)
    }
  }

  // An in-flight frame must not outlive the page.
  useEffect(() => () => {
    if (edge.current.frame !== null) cancelAnimationFrame(edge.current.frame)
  }, [])

  const banner = banners[0] ?? null

  /* The payroll API also returns the month in progress — today's July row is a
   * running figure, not money received. "Net take-home" must mean the last
   * month actually paid out, so periods on or after the current calendar month
   * are excluded from the headline, the trend and the chart.
   *
   * If the only period on file IS the current one (a new joiner, say), it is
   * shown rather than an empty card, but tagged so it never reads as final. */
  const payMonths = toPayMonths(payData ?? [])
  const thisMonth = isoOf(new Date()).slice(0, 7)
  const paidMonths = payMonths.filter((m) => m.period < thisMonth)

  const shownMonths = paidMonths.length > 0 ? paidMonths : payMonths
  const chartMonths = shownMonths.slice(-PAY_MONTHS)
  const latestPay = shownMonths[shownMonths.length - 1] ?? null
  const previousPay = shownMonths[shownMonths.length - 2] ?? null
  const isInProgress = latestPay !== null && latestPay.period >= thisMonth
  const payMax = chartMonths.reduce((max, m) => Math.max(max, m.net), 0)
  const netPay = latestPay?.net ?? 0
  const payTrend =
    latestPay && previousPay && previousPay.net > 0
      ? ((latestPay.net - previousPay.net) / previousPay.net) * 100
      : null

  const payVal = useCountUp(netPay, 1400)
  // Mask built from the settled amount: one evenly spaced dot per digit, and a
  // slot reserved for the full formatted string (separators included) so
  // revealing the number never widens the row.
  const payText = inr(netPay)
  const payDots = payText.replace(/\D/g, '').length
  const leaveVal = useCountUp(LEAVE_LEFT, 800)
  const attVal = useCountUp(ATT_PCT, 1000)


  const now = new Date()
  const hour = now.getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
  // Feedback: greeting icon needs to feel like the time of day, not a
  // generic sparkle. Sunrise for morning, sun for afternoon, moon for
  // evening (all three exist in AppIcon).
  const greetingIcon: AppIconName =
    hour < 12 ? 'sunrise' : hour < 17 ? 'sun' : 'moon'
  const todayLabel = now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

  // Today's holiday from the off-days API, or null when today isn't one. Off
  // days now include Week Off and Leave too, so only a Holiday-type entry lights
  // the banner.
  const todayIso = isoOf(now)
  const todayHoliday = (offDaysData ?? []).find((raw) => {
    const h = raw as unknown as Record<string, unknown>
    const date = pickString(h, ['off_date', 'holiday_date', 'date']) ?? ''
    if (date.slice(0, 10) !== todayIso) return false
    const type = (pickString(h, ['type', 'off_type', 'holiday_type']) ?? '').toLowerCase()
    return type === '' || type.includes('holiday')
  })
  const holidayName = todayHoliday
    ? pickString(todayHoliday as unknown as Record<string, unknown>, [
        'off_day_desc', 'holiday_desc', 'description',
      ]) ?? 'Holiday'
    : null


  // Which cards exist at all is decided by home-page-config, so wait for it
  // before drawing any of them. Rendering first and hiding a moment later is
  // what made the page look inconsistent between loads.
  if (cardsLoading) return <PageLoader />

  // Expand-to-fullscreen icon button that sits inside a card's label. Keeps
  // all four sections consistent.
  const expandBtn = (key: NonNullable<typeof fullscreen>, aria: string) => (
    <button
      type="button"
      className="db-expand"
      onClick={() => setFullscreen(key)}
      aria-label={aria}
      title={aria}
    >
      {/* Bidirectional diagonal — two arrowheads pushing apart along one
          axis, which is the "expand in place" idiom. Paired with the single
          diagonal on .db-enlarge, which means "this navigates away".
          The previous path repeated its M4 16l12-12 segment twice. */}
      <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 4h4v4M16 4l-5 5M8 16H4v-4M4 16l5-5" />
      </svg>
    </button>
  )

  return (
    <div className="db">
      {/* Greeting — home-page-config 'Welcome Card' */}
      {isCardVisible(...HOME_CARDS.welcome) && (
      <div className="db-greeting stagger-1">
        <div className="db-greeting-bg" />
        <div className="db-greeting-content">
          <h2>
            <span className="greeting-icon" aria-hidden><AppIcon name={greetingIcon} size={32} /></span> {greeting}!
            <MoodWidget />
          </h2>
          <p>{todayLabel}</p>
          {holidayName && (
            <span className="db-holiday"><AppIcon name="party" size={14} /> Today is a Holiday — {holidayName}</span>
          )}
        </div>
        {weather && (
          <div className="db-greeting-weather">
            <div className="db-weather-main">
              <span className="db-weather-icon"><AppIcon name={weather.currentIcon} size={28} /></span>
              <div className="db-weather-info">
                <span className="db-weather-temp">{weather.currentTemp}°<small>{weather.currentDesc}</small></span>
              </div>
            </div>
            <div className="db-weather-forecast">
              {weather.city && (
                <span className="db-weather-city">
                  <AppIcon name="pin-location" size={12} /> {weather.city}
                </span>
              )}
              <div className="db-weather-days">
                <div className="db-weather-day">
                  <span className="db-weather-day-label">Today</span>
                  <span className="db-weather-day-range">{weather.todayHigh}° / {weather.todayLow}°</span>
                </div>
                <div className="db-weather-day">
                  <span className="db-weather-day-label">Tomorrow</span>
                  <span className="db-weather-day-range"><AppIcon name={weather.tomorrowIcon} size={12} /> {weather.tomorrowHigh}° / {weather.tomorrowLow}°</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
      )}

      {/* Dashboard banner — GET /employees/dashboard-banner, 'Alert' card */}
      {banner && !dismissedBanner && isCardVisible(...HOME_CARDS.alert) && (
        <div className="db-alert stagger-1" role="alert">
          <span className="db-alert-icon"><AppIcon name={banner.icon} size={18} /></span>
          <div className="db-alert-text">
            {banner.title && <span className="db-alert-title">{banner.title}</span>}
            <span className="db-alert-msg">{banner.message}</span>
          </div>
          <button
            className="db-alert-close"
            onClick={() => setDismissedBanner(true)}
            aria-label="Dismiss alert"
          >
            <AppIcon name="x" size={14} />
          </button>
        </div>
      )}

      {/* News ticker — GET /employees/news */}
      {news.length > 0 && isCardVisible(...HOME_CARDS.news) && (
        <div className="db-notify stagger-1">
          <div className="db-notify-bar">
            <div className="db-ticker">
              <div className="db-ticker-track">
                {[0, 1].map((track) => (
                  <span className="db-ticker-text" key={track}>
                    {news.map((n, i) => (
                      <span className="db-ticker-item" key={`${track}-${i}`}>
                        <AppIcon name="megaphone" size={13} />
                        <span>{n.title}</span>
                        {i < news.length - 1 && <span className="db-ticker-sep">·</span>}
                      </span>
                    ))}
                  </span>
                ))}
              </div>
            </div>
            {/* One way in, not two: the bell opens the same popup the expand
                control used to, so the inline dropdown is gone. */}
            <button
              className="db-notify-toggle"
              onClick={() => setFullscreen('news')}
              aria-label={`Open notifications (${news.length})`}
              title="Open notifications"
            >
              <AppIcon name="bell" size={14} /> {news.length}
            </button>
          </div>
        </div>
      )}

      {/* Clubbed action + stat cards (horizontal scroll with nav arrows) */}
      {isCardVisible(...HOME_CARDS.homeCards) && (
      <div
        className="db-cards-wrap stagger-2"
        // On the wrap rather than the strip so the arrow buttons, which sit
        // over the strip's ends, count as the edge too.
        onMouseMove={onCardsMouseMove}
        onMouseLeave={stopEdgeScroll}
      >
        <button
          className="db-cards-nav db-cards-nav--left"
          onClick={() => scrollCards(-1)}
          aria-label="Scroll cards left"
        >
          ‹
        </button>
        <button
          className="db-cards-nav db-cards-nav--right"
          onClick={() => scrollCards(1)}
          aria-label="Scroll cards right"
        >
          ›
        </button>
        <section
          className="db-cards"
          aria-label="Quick actions"
          ref={cardsRef}
        >
        {/* Apply Leave + leave balance */}
        {showCard(CARD_KEYS.leaveBalance) && (
        <article className="db-card db-card--violet">
          <div className="db-card-head">
            <span className="db-card-icon"><AppIcon name="pen" size={18} /></span>
            <div className="db-card-stat">
              <span className="db-card-stat-num">{leaveVal}</span>
              <span className="db-card-stat-unit">days left</span>
            </div>
          </div>
          <span className="db-card-title">Leave Balance</span>
          <div className="db-card-mini">
            {LEAVES.map((l) => (
              <span className="db-card-chip" key={l.type} style={{ ['--chip' as string]: l.color } as CSSProperties}>
                {l.type} {l.total - l.used}
              </span>
            ))}
          </div>
        </article>
        )}

        {/* Mark Attendance + % + check in/out */}
        {showCard(CARD_KEYS.attendance) && (
        <article className="db-card db-card--mint">
          <div className="db-card-head">
            <span className="db-card-icon"><AppIcon name="pin-location" size={18} /></span>
            <div className="db-card-stat">
              <span className="db-card-stat-num">{attVal}%</span>
              <span className="db-card-stat-unit">attendance</span>
            </div>
          </div>
          <span className="db-card-title">Mark Attendance</span>
          {/* Label stays quiet, the time itself carries the emphasis — these
              are the two figures the card exists to report. */}
          <div className="db-card-io-status">
            <span className="db-io-stat">
              <span className="db-io-stat-label">In</span>
              <span className={`db-io-stat-time${checkIn ? ' is-set' : ''}`}>
                {checkIn ? toPunchTime(checkIn) : '—'}
              </span>
            </span>
            <span className="db-io-stat db-io-stat--out">
              <span className="db-io-stat-label">Out</span>
              <span className={`db-io-stat-time${checkOut ? ' is-set' : ''}`}>
                {checkOut ? toPunchTime(checkOut) : '—'}
              </span>
            </span>
          </div>
          <div className="db-card-io">
            <button
              className="db-io-btn db-io-btn--in"
              disabled={!!checkIn || punchBusy}
              onClick={() => handlePunch('IN')}
            >
              {punching === 'IN' ? 'Checking in…' : 'Check-in'}
            </button>
            <button
              className="db-io-btn db-io-btn--out"
              disabled={!checkIn || !!checkOut || punchBusy}
              onClick={() => handlePunch('OUT')}
            >
              {punching === 'OUT' ? 'Checking out…' : 'Check-out'}
            </button>
          </div>
          {punchError && (
            <span className="db-io-error" role="alert">{punchError}</span>
          )}
        </article>
        )}

        {/* Expense Claim + pending */}
        {showCard(CARD_KEYS.expenseClaim) && (
        <article className="db-card db-card--sky">
          <div className="db-card-head">
            <span className="db-card-icon"><AppIcon name="receipt" size={18} /></span>
            <div className="db-card-stat">
              <span className="db-card-stat-num">{PENDING_CLAIMS}</span>
              <span className="db-card-stat-unit">pending</span>
            </div>
          </div>
          <span className="db-card-title">Expense Claim</span>
          <div className="db-card-mini">
            <span className="db-card-chip">₹4,200 in review</span>
          </div>
        </article>
        )}

        {/* Working days / on-time streak */}
        <article className="db-card db-card--amber">
          <div className="db-card-head">
            <span className="db-card-icon"><AppIcon name="award" size={18} /></span>
            <div className="db-card-stat">
              <span className="db-card-stat-num">{ONTIME}</span>
              <span className="db-card-stat-unit">on-time days</span>
            </div>
          </div>
          <span className="db-card-title">This Month</span>
          <div className="db-card-mini">
            <span className="db-card-chip">{WORKING_DAYS - DAYS_DONE} working days left</span>
          </div>
        </article>

        {/* Extra quick links — same style as the cards above */}
        {QUICK_LINKS.filter((q) => !q.cardKey || showCard(q.cardKey)).map((q) => (
          <article
            className={`db-card db-card--${q.accent}`}
            key={q.label}
            onClick={() => navigate(q.path)}
            style={{ cursor: 'pointer' }}
          >
            <div className="db-card-head">
              <span className="db-card-icon"><AppIcon name={q.icon} size={18} /></span>
              <span className="db-card-arrow">→</span>
            </div>
            <span className="db-card-title">{q.label}</span>
            <div className="db-card-mini">
              <span className="db-card-chip">{q.hint}</span>
            </div>
          </article>
        ))}
        </section>
      </div>
      )}

      {/* Pay hero — amount, month, trend and bars all from payroll-summary */}
      {isCardVisible(...HOME_CARDS.netPay) && latestPay && (
      <section className="db-pay stagger-3">
        <div className="db-pay-bg" />
        <div className="db-pay-content">
          <p className="db-label">
            <AppIcon name="wallet" size={14} /> Net take-home — {formatMonthLong(`${latestPay.period}-01`)}
            {isInProgress && <span className="db-pay-tag">In progress</span>}
          </p>
          <div className="db-pay-amount">
            <span className="db-rupee">₹</span>
            {/* One dot per digit, evenly spaced — each sits in a cell exactly a
                digit wide, so the gaps are identical all the way across. The
                slot reserves the full formatted width (commas included) off the
                settled value, so neither toggling the eye nor the count-up
                animation moves the eye button. */}
            <span
              className="db-pay-slot"
              style={{ ['--pay-len' as string]: payText.length } as CSSProperties}
            >
              {showSalary ? (
                <span className="db-pay-num">{inr(payVal)}</span>
              ) : (
                <span
                  className="db-pay-num db-pay-num--masked"
                  aria-label="Amount hidden"
                >
                  {Array.from({ length: payDots }, (_, i) => (
                    <span className="db-pay-dot" key={i}>
                      •
                    </span>
                  ))}
                </span>
              )}
            </span>
            <button
              className="db-eye"
              onClick={() => setShowSalary((v) => !v)}
              aria-label={showSalary ? 'Hide salary' : 'Show salary'}
              title={showSalary ? 'Hide salary' : 'Show salary'}
            >
              {showSalary ? (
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
          {payTrend !== null && previousPay && Math.abs(payTrend) >= 0.05 && (
            <div className="db-pay-meta">
              <span className="db-pay-trend">
                {payTrend >= 0 ? '↑' : '↓'} {Math.abs(payTrend).toFixed(1)}% vs{' '}
                {previousPay.label}
              </span>
            </div>
          )}
        </div>
        {/* One bar per pay period the API returned, latest on the right. */}
        <div className="db-pay-chart">
          {chartMonths.map((month, i) => {
            const height = payMax > 0 ? ((month.net / payMax) * 100).toFixed(1) : '0'
            const isCurrent = month.period === latestPay?.period
            const style: CSSProperties = {
              height: `${height}%`,
              animationDelay: `${i * 0.1}s`,
              ...(isCurrent ? {} : { background: BAR_COLORS[i % BAR_COLORS.length] }),
            }
            return (
              <div className="db-bar-col" key={month.period}>
                <div className="db-bar-track">
                  <div
                    className={`db-bar-fill${isCurrent ? ' db-bar--current' : ''}`}
                    style={style}
                  />
                  {/* Instant hover bubble — a native title tooltip waits about
                      a second before appearing. Masked like the headline
                      figure while the salary is hidden. */}
                  <span className="db-bar-tip" role="tooltip">
                    {month.label}{' '}
                    <strong>{showSalary ? `₹${inr(month.net)}` : '₹ ••••'}</strong>
                  </span>
                </div>
                <span className="db-bar-label">{month.label}</span>
              </div>
            )
          })}
        </div>
      </section>
      )}

      {/* Fun fact */}
      {isCardVisible(...HOME_CARDS.announcement) && (
      <div className="db-fun stagger-4">
        <span className="db-fun-icon"><AppIcon name={fact.icon} size={22} /></span>
        <div className="db-fun-text">
          <div className="db-fun-title">{fact.title}</div>
          <div className="db-fun-body">{fact.body}</div>
        </div>
        <button
          className="db-fun-btn"
          onClick={() => setFactIdx((i) => (i + 1) % FUN_FACTS.length)}
        >
          Next tip →
        </button>
      </div>
      )}

      {/* To-Do + one-week attendance */}
      <section className="db-row stagger-4">
        {/* To-Do — no count and no status claim in the heading; each row says
            where it stands. Open tasks always render; completed tasks are
            capped at the latest 10 with a View All expand button. */}
        {isCardVisible(...HOME_CARDS.todo) && (() => {
          const openTodos = todos.filter((t) => !t.done)
          const doneTodos = todos.filter((t) => t.done)
          const visibleDone = showAllDone ? doneTodos : doneTodos.slice(0, 10)
          const hiddenCount = doneTodos.length - visibleDone.length
          const renderTodo = (t: TodoView, i: number) => (
            <div
              className={`db-todo db-todo--${t.u}${t.done ? ' is-done' : ''}`}
              key={`${t.text}-${i}`}
            >
              <span className="db-todo-icon"><AppIcon name={t.icon} size={14} /></span>
              <span className="db-todo-text">{t.text}</span>
              {t.done && t.status && (
                <span className="db-todo-status">{t.status}</span>
              )}
              {!t.done && t.due && <span className="db-todo-due">Due {t.due}</span>}
            </div>
          )
          return (
        <div className="db-box">
          <p className="db-label">
            <AppIcon name="check-circle" size={14} /> To-Do
            {/* Feedback: the to-do fullscreen popup was redundant — route
                to My Activity, which is the full view of the same list. */}
            <button
              type="button"
              className="db-enlarge"
              onClick={() => navigate('/my-activity')}
              aria-label="Open My Activity"
              title="Open My Activity"
            >
              {/* Single diagonal arrow, the redirect icon — this leaves the
                  page. It was a play triangle on the expand class, which read
                  as neither. */}
              <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M7 13L13 7M8 7h5v5" />
              </svg>
            </button>
          </p>
          <div className="db-todo-list">
            {/* Spinner until the tasks call resolves — otherwise "all caught up"
                shows first and is replaced a moment later by a list of tasks. */}
            {tasksPending && (
              <DataState
                loading
                error={null}
                compact
                loadingText="Loading tasks…"
              />
            )}
            {!tasksPending && todos.length === 0 && (
              <p className="db-empty">Nothing pending — you're all caught up.</p>
            )}
            {openTodos.map(renderTodo)}
            {visibleDone.length > 0 && openTodos.length > 0 && (
              <div className="db-todo-divider">Completed</div>
            )}
            {visibleDone.map((t, i) => renderTodo(t, openTodos.length + i))}
            {hiddenCount > 0 && (
              <button
                className="db-todo-expand"
                onClick={() => setShowAllDone(true)}
                type="button"
              >
                View all {doneTodos.length} completed ({hiddenCount} more)
              </button>
            )}
            {showAllDone && doneTodos.length > 10 && (
              <button
                className="db-todo-expand"
                onClick={() => setShowAllDone(false)}
                type="button"
              >
                Show less
              </button>
            )}
          </div>
        </div>
          )
        })()}

        {/* One-week attendance */}
        {isCardVisible(...HOME_CARDS.calendar) && (
        <div className="db-box">
          <p className="db-label">
            <AppIcon name="calendar" size={14} /> This week's shifts
            <button
              className="db-enlarge"
              onClick={() => navigate('/my-activity/calendar')}
              aria-label="Open full calendar"
              title="Open the full calendar"
            >
              {/* Single diagonal arrow: this navigates to the calendar page,
                  so it must not read as the bidirectional expand-in-place
                  control the cards above use. */}
              <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M7 13L13 7M8 7h5v5" />
              </svg>
            </button>
          </p>
          {/* The dates are local, so the strip draws immediately; the cells wear
              a shimmer until the roster arrives rather than flicking colour. */}
          <div className={`db-week${shiftsLoading ? ' is-loading' : ''}`}>
            {weekDays.map((d) => {
              const iso = isoOf(d)
              const ev = shiftByDate[iso]
              return (
                <div className="db-week-day" key={iso}>
                  <span className="db-week-dow">{DOW_SHORT[d.getDay()]}</span>
                  <span
                    className={`db-week-cell${ev ? ' has-shift' : ''}`}
                    style={ev ? ({ '--cell': ev.color || 'var(--muted)' } as CSSProperties) : undefined}
                    title={ev ? `${d.getDate()} — ${ev.type}` : iso}
                  >
                    {d.getDate()}
                  </span>
                </div>
              )
            })}
          </div>
          {shiftLegend.length > 0 && (
            <div className="hm-legend">
              {shiftLegend.map(({ type, color }) => (
                <span className="hm-legend-item" key={type}>
                  <span
                    className="hm-legend-dot"
                    style={{ background: color || 'var(--muted)' }}
                  />
                  {type}
                </span>
              ))}
            </div>
          )}
        </div>
        )}
      </section>

      {/* Celebrations — split into Birthdays and Work Anniversaries so each
          gets its own visual weight. Anniversary years are highlighted with a
          soft blink to draw the eye. The API can return the same person under
          multiple empids on the same day; dedupe within each section by name +
          year so the list reads cleanly. */}
      {isCardVisible(...HOME_CARDS.celebrations) && (() => {
        const dedupe = (arr: PersonView[]) => {
          const seen = new Set<string>()
          const out: PersonView[] = []
          for (const p of arr) {
            const key = `${p.kind}|${p.name.trim().toLowerCase()}|${p.years ?? ''}|${p.date}`
            if (seen.has(key)) continue
            seen.add(key)
            out.push(p)
          }
          return out
        }
        const birthdays = dedupe(people.filter((p) => p.kind === 'birthday'))
        const anniversaries = dedupe(people.filter((p) => p.kind === 'anniversary'))
        const others = dedupe(people.filter((p) => p.kind === 'other'))
        const renderPerson = (p: PersonView, i: number) => (
          <div className="db-person" key={`${p.name}-${i}`} style={{ animationDelay: `${0.8 + i * 0.1}s` }}>
            <div className={`db-avatar db-avatar--${p.hue}`}>
              <span className="db-avatar-text">{p.initials}</span>
            </div>
            <div className="db-person-info">
              <span className="db-person-name">{p.name}</span>
              <span className="db-person-event">
                <AppIcon name={p.icon} size={11} />{' '}
                {p.kind === 'anniversary' && p.years !== null ? (
                  <>
                    <span className="db-anniv-year">
                      {p.years}
                      <sup className="db-anniv-year-sup">{ordinalSuffix(p.years)}</sup>
                    </span>{' '}
                    Work Anniversary
                  </>
                ) : (
                  p.event
                )}
              </span>
            </div>
            <span className="db-person-date">{p.date}</span>
          </div>
        )
        return (
      <section className="stagger-6 db-celebrations">
        {eventsPending && (
          <div className="db-box">
            <p className="db-label"><AppIcon name="gift" size={14} /> Celebrate together</p>
            <DataState
              loading
              error={null}
              compact
              loadingText="Loading celebrations…"
            />
          </div>
        )}
        {!eventsPending && people.length === 0 && (
          <div className="db-box">
            <p className="db-label"><AppIcon name="gift" size={14} /> Celebrate together</p>
            <p className="db-empty">No birthdays or anniversaries coming up.</p>
          </div>
        )}
        {!eventsPending && birthdays.length > 0 && (
          <div className="db-box">
            <p className="db-label">
              <AppIcon name="cake" size={14} /> Birthdays
              {expandBtn('birthdays', 'Expand birthdays')}
            </p>
            <div className="db-celeb-list">
              {birthdays.map(renderPerson)}
            </div>
          </div>
        )}
        {!eventsPending && anniversaries.length > 0 && (
          <div className="db-box">
            <p className="db-label">
              <AppIcon name="party" size={14} /> Work Anniversaries
              {expandBtn('anniversaries', 'Expand work anniversaries')}
            </p>
            <div className="db-celeb-list">
              {anniversaries.map(renderPerson)}
            </div>
          </div>
        )}
        {!eventsPending && others.length > 0 && (
          <div className="db-box">
            <p className="db-label"><AppIcon name="gift" size={14} /> Celebrations</p>
            <div className="db-celeb-list">
              {others.map(renderPerson)}
            </div>
          </div>
        )}
      </section>
        )
      })()}

      {/* Fullscreen expansion — reuses the section's own render helpers so the
          look stays consistent with the card version. Portalled so it escapes
          the dashboard's scroll/transform stacking context. */}
      {fullscreen &&
        createPortal(
          <DbFullscreen
            title={
              fullscreen === 'birthdays' ? (<><AppIcon name="cake" size={18} /> Birthdays</>) :
              fullscreen === 'anniversaries' ? (<><AppIcon name="party" size={18} /> Work Anniversaries</>) :
              fullscreen === 'todo' ? (<><AppIcon name="check-circle" size={18} /> To-Do</>) :
              (<><AppIcon name="bell" size={18} /> News</>)
            }
            ariaLabel={
              fullscreen === 'birthdays' ? 'Birthdays' :
              fullscreen === 'anniversaries' ? 'Work Anniversaries' :
              fullscreen === 'todo' ? 'To-Do' :
              'News'
            }
            onClose={() => setFullscreen(null)}
          >
            {fullscreen === 'birthdays' && (
              <div className="db-fs-list is-2col">
                {dedupePeople(people.filter((p) => p.kind === 'birthday')).map((p, i) => renderFsPerson(p, i))}
              </div>
            )}
            {fullscreen === 'anniversaries' && (
              <div className="db-fs-list is-2col">
                {dedupePeople(people.filter((p) => p.kind === 'anniversary')).map((p, i) => renderFsPerson(p, i))}
              </div>
            )}
            {fullscreen === 'todo' && (
              <div className="db-fs-list">
                {todos.map((t, i) => (
                  <div
                    className={`db-todo db-todo--${t.u}${t.done ? ' is-done' : ''}`}
                    key={`${t.text}-${i}`}
                  >
                    <span className="db-todo-icon"><AppIcon name={t.icon} size={14} /></span>
                    <span className="db-todo-text">{t.text}</span>
                    {t.done && t.status && (
                      <span className="db-todo-status">{t.status}</span>
                    )}
                    {!t.done && t.due && <span className="db-todo-due">Due {t.due}</span>}
                  </div>
                ))}
              </div>
            )}
            {fullscreen === 'news' && (
              <div className="db-fs-list">
                {news.map((n, i) => (
                  <div className="db-notify-item" key={`${n.title}-${i}`}>
                    <span className="db-notify-icon"><AppIcon name="megaphone" size={14} /></span>
                    <span className="db-notify-text">
                      {n.title}
                      {n.subtitle ? ` — ${n.subtitle}` : ''}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </DbFullscreen>,
          document.body,
        )}

    </div>
  )
}

/** Portal-mounted fullscreen wrapper used by the four homepage expand
 *  buttons (Birthdays, Anniversaries, To-Do, News). ESC closes. */
function DbFullscreen({
  title,
  ariaLabel,
  children,
  onClose,
}: {
  title: ReactNode
  ariaLabel: string
  children: ReactNode
  onClose: () => void
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="db-fs" role="dialog" aria-label={ariaLabel} onClick={onClose}>
      <div className="db-fs-card" onClick={(e) => e.stopPropagation()}>
        <div className="db-fs-head">
          <span className="db-fs-title">{title}</span>
          <button
            type="button"
            className="db-fs-close"
            onClick={onClose}
            aria-label="Close"
          >
            <AppIcon name="x" size={14} />
          </button>
        </div>
        <div className="db-fs-body">{children}</div>
      </div>
    </div>
  )
}

/** Dedupe people the same way the celebration section does — keyed by
 *  name + years + date. Extracted so the fullscreen list can reuse it. */
function dedupePeople(arr: PersonView[]): PersonView[] {
  const seen = new Set<string>()
  const out: PersonView[] = []
  for (const p of arr) {
    const key = `${p.kind}|${p.name.trim().toLowerCase()}|${p.years ?? ''}|${p.date}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push(p)
  }
  return out
}

/** Same person row as the celebration card, extracted for the fullscreen
 *  modal. Kept in module scope so it doesn't need the closure state. */
function renderFsPerson(p: PersonView, i: number): ReactNode {
  return (
    <div className="db-person" key={`${p.name}-${i}`}>
      <div className={`db-avatar db-avatar--${p.hue}`}>
        <span className="db-avatar-text">{p.initials}</span>
      </div>
      <div className="db-person-info">
        <span className="db-person-name">{p.name}</span>
        <span className="db-person-event">
          <AppIcon name={p.icon} size={14} />{' '}
          {p.kind === 'anniversary' && p.years !== null ? (
            <>
              <span className="db-anniv-year">
                {p.years}
                <sup className="db-anniv-year-sup">{ordinalSuffix(p.years)}</sup>
              </span>{' '}
              Work Anniversary
            </>
          ) : (
            p.event
          )}
        </span>
      </div>
      <span className="db-person-date">{p.date}</span>
    </div>
  )
}
