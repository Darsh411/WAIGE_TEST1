/**
 * Shared display formatters.
 *
 * Defaults match the source pages (Indian grouping, 2 decimals, DD/MM/YYYY).
 * AppConfigProvider overrides them at runtime from GET /employees/home-page-config
 * (`currency`, `decimal`, `apply_coma`, `date_format`) by calling
 * applyFormatPreferences(), so every page already using these helpers follows
 * the employee's configured formats without further changes.
 */

interface FormatConfig {
  locale: string
  decimals: number
  applyComma: boolean
  currencySymbol: string
  dateFormat: string
}

const DEFAULT_CONFIG: FormatConfig = {
  locale: 'en-IN',
  decimals: 2,
  applyComma: true,
  currencySymbol: '₹',
  dateFormat: 'DD/MM/YYYY',
}

let config: FormatConfig = { ...DEFAULT_CONFIG }
let numberFormatter = buildFormatter(config)
let axisFormatter = buildFormatter({ ...config, decimals: 0 })

function buildFormatter(cfg: FormatConfig): Intl.NumberFormat {
  return new Intl.NumberFormat(cfg.locale, {
    minimumFractionDigits: cfg.decimals,
    maximumFractionDigits: cfg.decimals,
    useGrouping: cfg.applyComma,
  })
}

/**
 * Applied by AppConfigProvider once home-page-config resolves. Cheap to call on
 * every render — it rebuilds the formatter only when something actually changed.
 */
export const applyFormatPreferences = (prefs: {
  currency?: string | null
  currencySymbol?: string
  decimals?: number
  applyComma?: boolean
  dateFormat?: string
}): void => {
  const locale =
    prefs.currency && /rup|inr/i.test(prefs.currency) ? 'en-IN'
      : prefs.currency ? 'en-US'
        : DEFAULT_CONFIG.locale
  const next: FormatConfig = {
    locale,
    decimals: prefs.decimals ?? DEFAULT_CONFIG.decimals,
    applyComma: prefs.applyComma ?? DEFAULT_CONFIG.applyComma,
    currencySymbol: prefs.currencySymbol ?? DEFAULT_CONFIG.currencySymbol,
    dateFormat: prefs.dateFormat ?? DEFAULT_CONFIG.dateFormat,
  }
  const numbersChanged =
    next.locale !== config.locale ||
    next.decimals !== config.decimals ||
    next.applyComma !== config.applyComma
  config = next
  if (numbersChanged) {
    numberFormatter = buildFormatter(config)
    axisFormatter = buildFormatter({ ...config, decimals: 0 })
  }
}

/** Configured currency symbol, e.g. '₹'. */
export const currencySymbol = (): string => config.currencySymbol

/**
 * Amount in the configured number format (no symbol) — 2,00,000.00 by default.
 * Reports show numbers without a leading ₹, matching the source.
 */
export const formatAmount = (n: number | null | undefined): string => {
  if (n == null) return '—'
  if (Number.isNaN(n)) return '—'
  return numberFormatter.format(n)
}

/**
 * Chart axis tick in the configured grouping, without decimals — 1,20,000 by
 * default. Ticks are round figures, so '.00' on every one is only noise.
 */
export const formatAxisAmount = (n: number): string =>
  Number.isFinite(n) ? axisFormatter.format(n) : ''

/** Amount prefixed with the configured currency symbol. */
export const formatCurrency = (n: number | null | undefined): string =>
  n == null || Number.isNaN(n) ? '—' : `${config.currencySymbol}${numberFormatter.format(n)}`

const MONTHS_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
]
const MONTHS_LONG = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

/** Renders Y/M/D through a pattern such as 'DD/MM/YYYY' or 'DD-MON-YYYY'. */
const renderPattern = (
  pattern: string,
  y: string,
  mo: string,
  d: string
): string =>
  pattern.replace(/MONTH|MMMM|MON|MMM|YYYY|YY|MM|DD/gi, (token) => {
    const idx = Number(mo) - 1
    switch (token.toUpperCase()) {
      case 'YYYY':
        return y
      case 'YY':
        return y.slice(2)
      case 'MONTH':
      case 'MMMM':
        return MONTHS_LONG[idx] ?? mo
      case 'MON':
      case 'MMM':
        return MONTHS_SHORT[idx] ?? mo
      case 'MM':
        return mo
      case 'DD':
        return d
      default:
        return token
    }
  })

/**
 * ISO YYYY-MM-DD in the configured date format (DD/MM/YYYY by default).
 * Anything that isn't a plain ISO date passes through unchanged.
 */
export const formatDate = (iso: string | null | undefined): string => {
  if (!iso) return '—'
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!m) return iso
  const [, y, mo, d] = m
  return renderPattern(config.dateFormat, y, mo, d)
}

/** Format ISO into 'Mon YYYY' (e.g. 'June 2026'). */
export const formatMonthLong = (iso: string | null | undefined): string => {
  if (!iso) return '—'
  const m = iso.match(/^(\d{4})-(\d{2})/)
  if (!m) return iso
  const date = new Date(Number(m[1]), Number(m[2]) - 1, 1)
  return date.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
}
