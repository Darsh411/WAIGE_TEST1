// Translates the backend's home-page configuration into the tokens this app
// already speaks: body[data-font] / body[data-accent] values, the text-size
// index used by TopBar, and number/date formatting options.
//
// Source: GET /v1/employees/home-page-config. Every row repeats the same
// employee-level preferences, so the parser reads them off the first row and
// treats the rows themselves as the per-card visibility list.
//
// Unknown values are never forced onto the UI — each mapper returns null when
// it does not recognise a value, and the caller keeps its existing default.

import type { HomePageConfigItem, MenuListItem, TFlag } from '../types/employee'

/** Legacy 'T'/'F' flag → boolean. Tolerates 't', 'Y', 'true', 1. */
export const isTrue = (flag: TFlag | boolean | number | null | undefined): boolean => {
  if (typeof flag === 'boolean') return flag
  if (typeof flag === 'number') return flag !== 0
  const v = String(flag ?? '').trim().toLowerCase()
  return v === 't' || v === 'true' || v === 'y' || v === 'yes' || v === '1'
}

/** Explicitly false — distinct from "not specified". */
export const isFalse = (flag: TFlag | null | undefined): boolean => {
  const v = String(flag ?? '').trim().toLowerCase()
  return v === 'f' || v === 'false' || v === 'n' || v === 'no' || v === '0'
}

/** Compare names ignoring case, spaces, hyphens and underscores. */
export const normKey = (value: string): string =>
  value.toLowerCase().replace(/[^a-z0-9]/g, '')

// ─── Font ─── body[data-font] values defined in tokens.css / index.css.
const FONTS: Record<string, string> = {
  manrope: 'zen',
  zen: 'zen',
  editorial: 'editorial',
  fraunces: 'editorial',
  grotesk: 'grotesk',
  classic: 'classic',
  playfair: 'classic',
  poppins: 'poppins',
  dmsans: 'dm-sans',
  nunito: 'nunito',
  outfit: 'outfit',
  jakarta: 'jakarta',
  jakartasans: 'jakarta',
  plusjakartasans: 'jakarta',
  raleway: 'raleway',
}

export const toFontToken = (value: string | null | undefined): string | null =>
  value ? (FONTS[normKey(value)] ?? null) : null

// ─── Accent ─── body[data-accent] values ('zen' is the default :root palette).
const ACCENTS: Record<string, string> = {
  zen: 'zen',
  violet: 'zen',
  default: 'zen',
  ocean: 'ocean',
  blue: 'ocean',
  saffron: 'saffron',
  orange: 'saffron',
  gold: 'gold',
  champagne: 'gold',
  maroon: 'maroon',
  crimson: 'maroon',
  red: 'maroon',
}

export const toAccentToken = (value: string | null | undefined): string | null =>
  value ? (ACCENTS[normKey(value)] ?? null) : null

// ─── Text size ─── index into TopBar's ['', 'fs-lg', 'fs-xl'].
const TEXT_SIZES: Record<string, number> = {
  default: 0,
  normal: 0,
  small: 0,
  regular: 0,
  large: 1,
  lg: 1,
  medium: 1,
  extralarge: 2,
  xlarge: 2,
  xl: 2,
  xxl: 2,
}

export const toTextSizeIndex = (value: string | null | undefined): number | null => {
  if (!value) return null
  const idx = TEXT_SIZES[normKey(value)]
  return idx === undefined ? null : idx
}

// ─── Currency ───
const CURRENCY_SYMBOLS: Record<string, string> = {
  rupees: '₹',
  rupee: '₹',
  inr: '₹',
  dollar: '$',
  dollars: '$',
  usd: '$',
  euro: '€',
  eur: '€',
  pound: '£',
  gbp: '£',
  dirham: 'AED ',
  aed: 'AED ',
}

export const toCurrencySymbol = (value: string | null | undefined): string | null =>
  value ? (CURRENCY_SYMBOLS[normKey(value)] ?? null) : null

/** Grouping locale — Indian digit grouping (2,00,000) only for rupees. */
export const toNumberLocale = (currency: string | null | undefined): string =>
  currency && normKey(currency).startsWith('rup') ? 'en-IN'
    : currency && normKey(currency) === 'inr' ? 'en-IN'
      : 'en-US'

/** Employee-level UI preferences, resolved from home-page-config. */
export interface UiPreferences {
  /** body[data-font] token, or null when the backend value is unrecognised. */
  font: string | null
  /** body[data-accent] token, or null when unrecognised. */
  accent: string | null
  /** true = dark (night) mode, false = light, null = not specified. */
  nightMode: boolean | null
  /** 0 = default, 1 = large, 2 = extra large. null = not specified. */
  textSizeIdx: number | null
  /** Whether the assistant/chatbot launcher should be shown. */
  chatBot: boolean
  /** Currency name as sent by the backend, e.g. 'Rupees'. */
  currency: string | null
  /** Currency symbol for `currency`, e.g. '₹'. */
  currencySymbol: string
  /** Decimal places for amounts. */
  decimals: number
  /** Whether to apply thousand separators. */
  applyComma: boolean
  /** UI date pattern, e.g. 'DD/MM/YYYY'. */
  dateFormat: string
}

/** What the UI does when the API is unavailable — today's behaviour, unchanged. */
export const DEFAULT_PREFS: UiPreferences = {
  font: null,
  accent: null,
  nightMode: null,
  textSizeIdx: null,
  chatBot: true,
  currency: null,
  currencySymbol: '₹',
  decimals: 2,
  applyComma: true,
  dateFormat: 'DD/MM/YYYY',
}

/** Reads the employee-level preferences off the first configuration row. */
export const toUiPreferences = (
  rows: HomePageConfigItem[] | null | undefined
): UiPreferences => {
  const row = rows?.[0]
  if (!row) return DEFAULT_PREFS

  const decimals = Number(row.decimal)

  return {
    font: toFontToken(row.font),
    accent: toAccentToken(row.color),
    nightMode: isTrue(row.night_mode) ? true : isFalse(row.night_mode) ? false : null,
    textSizeIdx: toTextSizeIndex(row.text_size),
    // Only an explicit 'F' hides the chatbot; a missing field leaves it on.
    chatBot: !isFalse(row.chat_bot),
    currency: row.currency ?? null,
    currencySymbol: toCurrencySymbol(row.currency) ?? DEFAULT_PREFS.currencySymbol,
    decimals:
      Number.isFinite(decimals) && decimals >= 0 && decimals <= 6
        ? Math.trunc(decimals)
        : DEFAULT_PREFS.decimals,
    applyComma: !isFalse(row.apply_coma),
    dateFormat: row.date_format?.trim() || DEFAULT_PREFS.dateFormat,
  }
}

/**
 * Card names the backend marked `hidden = 'T'`, normalised for lookup.
 * Returns null when the config is unavailable, which callers read as
 * "show everything" — a backend outage must not blank the dashboard.
 */
export const toHiddenCards = (
  rows: HomePageConfigItem[] | null | undefined
): Set<string> | null => {
  if (!rows || rows.length === 0) return null
  return new Set(
    rows.filter((r) => isTrue(r.hidden)).map((r) => normKey(String(r.cards ?? '')))
  )
}

/** Menu entries indexed by both screen_id and screen_name for tolerant lookup. */
export const indexMenu = (
  rows: MenuListItem[] | null | undefined
): Map<string, MenuListItem> | null => {
  if (!rows || rows.length === 0) return null
  const idx = new Map<string, MenuListItem>()
  for (const row of rows) {
    if (row.screen_id) idx.set(normKey(String(row.screen_id)), row)
    if (row.screen_name) idx.set(normKey(String(row.screen_name)), row)
  }
  return idx
}
