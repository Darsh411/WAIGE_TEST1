// Tolerant readers for legacy API payloads.
//
// Several endpoints are documented loosely, and the live columns come straight
// out of DB functions — so the same value arrives as `nps_amount`, `NPS_AMOUNT`
// or `npsAmount` depending on the endpoint, and numbers sometimes arrive as
// strings ("1,234.50"). Reading one exact key silently yields undefined and
// renders a blank/zero row, so read through a candidate list plus an optional
// shape pattern instead.
//
// Candidates are matched case-, space-, hyphen- and underscore-insensitively.
// Patterns are matched against the *whole* normalised key, never a substring —
// a loose /per/ would happily match `payperiod`.

export const normKey = (key: string): string =>
  key.toLowerCase().replace(/[^a-z0-9]/g, '')

type Row = Record<string, unknown>

const indexRow = (row: Row): Map<string, unknown> => {
  const idx = new Map<string, unknown>()
  for (const [k, v] of Object.entries(row)) idx.set(normKey(k), v)
  return idx
}

const isBlank = (v: unknown): boolean =>
  v == null || (typeof v === 'string' && v.trim() === '')

/** First non-blank value among `keys`, then the first key fully matching `pattern`. */
export const pickField = (
  row: Row | null | undefined,
  keys: string[],
  pattern?: RegExp
): unknown => {
  if (!row) return undefined
  const idx = indexRow(row)

  for (const key of keys) {
    const value = idx.get(normKey(key))
    if (!isBlank(value)) return value
  }

  if (pattern) {
    for (const [key, value] of idx) {
      if (pattern.test(key) && !isBlank(value)) return value
    }
  }

  return undefined
}

/** Trimmed string for a field, or null when absent/blank. */
export const pickString = (
  row: Row | null | undefined,
  keys: string[],
  pattern?: RegExp
): string | null => {
  const value = pickField(row, keys, pattern)
  if (typeof value === 'string') return value.trim() || null
  if (typeof value === 'number') return String(value)
  return null
}

/**
 * Numeric value for a field, or null when absent/unparseable. Handles the
 * grouped strings legacy endpoints emit ("1,234.50") and bare numbers alike.
 * Null is deliberately distinct from 0 — callers show '—' rather than an
 * amount the API never sent.
 */
export const pickNumber = (
  row: Row | null | undefined,
  keys: string[],
  pattern?: RegExp
): number | null => {
  const value = pickField(row, keys, pattern)
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value === 'string') {
    const cleaned = value.replace(/[,\s₹]/g, '')
    if (cleaned === '') return null
    const n = Number(cleaned)
    return Number.isFinite(n) ? n : null
  }
  return null
}

const MONTHS_LONG = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

const MONTH_NUMBERS: Record<string, string> = {
  jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
  jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12',
}

/**
 * Pay period → 'YYYY-MM', or null when it can't be read. Payroll endpoints
 * report periods as 'APR-2025', 'April 2025', '04-2025' or already as
 * 'YYYY-MM'; callers need one comparable, sortable form.
 */
export const toIsoPeriod = (value: string | null | undefined): string | null => {
  if (!value) return null
  const raw = value.trim()
  if (/^\d{4}-\d{2}$/.test(raw)) return raw

  const named = raw.match(/^([a-z]{3})[a-z]*[-/\s](\d{4})$/i)
  if (named) {
    const month = MONTH_NUMBERS[named[1].toLowerCase()]
    if (month) return `${named[2]}-${month}`
  }

  const numeric = raw.match(/^(\d{1,2})[-/](\d{4})$/)
  if (numeric) return `${numeric[2]}-${numeric[1].padStart(2, '0')}`

  return null
}

/** 'YYYY-MM' → 'Jun'. Empty string when the period can't be read. */
export const shortMonthOf = (isoPeriod: string | null): string => {
  if (!isoPeriod) return ''
  const month = Number(isoPeriod.slice(5, 7))
  return MONTHS_LONG[month - 1]?.slice(0, 3) ?? ''
}

/**
 * Pay periods arrive in several shapes across this API — '2026-07', '072026',
 * '2026-07-01', '07/2026'. Render whichever one turns up as 'July 2026';
 * anything unrecognised passes through so nothing is silently swallowed.
 */
export const formatPayPeriod = (value: string | null | undefined): string => {
  if (!value) return ''
  const raw = value.trim()

  const month = (m: number, y: string): string =>
    m >= 1 && m <= 12 ? `${MONTHS_LONG[m - 1]} ${y}` : raw

  // 2026-07 / 2026-07-01 / 2026/07
  const isoish = raw.match(/^(\d{4})[-/](\d{1,2})(?:[-/]\d{1,2})?$/)
  if (isoish) return month(Number(isoish[2]), isoish[1])

  // 07-2026 / 07/2026
  const monthFirst = raw.match(/^(\d{1,2})[-/](\d{4})$/)
  if (monthFirst) return month(Number(monthFirst[1]), monthFirst[2])

  // Six digits are ambiguous: 072026 is MMYYYY, 202607 is YYYYMM. Whichever
  // split yields a real month 01–12 wins; if neither does, pass the value on.
  const six = raw.match(/^(\d{6})$/)
  if (six) {
    const mmYyyy = Number(raw.slice(0, 2))
    if (mmYyyy >= 1 && mmYyyy <= 12) return month(mmYyyy, raw.slice(2))
    const yyyyMm = Number(raw.slice(4))
    if (yyyyMm >= 1 && yyyyMm <= 12) return month(yyyyMm, raw.slice(0, 4))
  }

  return raw
}
