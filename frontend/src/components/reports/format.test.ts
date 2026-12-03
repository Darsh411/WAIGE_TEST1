import { describe, it, expect, afterEach } from 'vitest'
import {
  applyFormatPreferences,
  currencySymbol,
  formatAmount,
  formatAxisAmount,
  formatCurrency,
  formatDate,
} from './format'
import { DEFAULT_PREFS } from '../../utils/appConfig'

// The formatters carry module-level state that AppConfigProvider sets from
// GET /employees/home-page-config. Reset it after each test so ordering can't
// leak preferences between cases.
afterEach(() => applyFormatPreferences(DEFAULT_PREFS))

describe('defaults (no home page configuration)', () => {
  it('formats amounts with Indian grouping and 2 decimals', () => {
    expect(formatAmount(200000)).toBe('2,00,000.00')
    expect(formatAmount(0)).toBe('0.00')
    expect(formatAmount(null)).toBe('—')
  })

  it('formats ISO dates as DD/MM/YYYY and passes other strings through', () => {
    expect(formatDate('2026-07-28')).toBe('28/07/2026')
    expect(formatDate('July 2026')).toBe('July 2026')
    expect(formatDate(null)).toBe('—')
  })
})

describe('applyFormatPreferences', () => {
  it('applies the decimal count and the thousand-separator switch', () => {
    applyFormatPreferences({ decimals: 0, applyComma: false, currency: 'Rupees' })
    expect(formatAmount(200000)).toBe('200000')

    applyFormatPreferences({ decimals: 3, applyComma: true, currency: 'Rupees' })
    expect(formatAmount(1234.5)).toBe('1,234.500')
  })

  it('switches the date pattern', () => {
    applyFormatPreferences({ dateFormat: 'MM/DD/YYYY' })
    expect(formatDate('2026-07-28')).toBe('07/28/2026')

    applyFormatPreferences({ dateFormat: 'DD-MON-YYYY' })
    expect(formatDate('2026-07-28')).toBe('28-Jul-2026')

    applyFormatPreferences({ dateFormat: 'YYYY-MM-DD' })
    expect(formatDate('2026-07-28')).toBe('2026-07-28')
  })

  it('switches the currency symbol and grouping locale', () => {
    applyFormatPreferences({ currency: 'Dollar', currencySymbol: '$' })
    expect(currencySymbol()).toBe('$')
    // Non-rupee currencies group in thousands, not lakhs.
    expect(formatCurrency(200000)).toBe('$200,000.00')
  })
})

describe('formatAxisAmount', () => {
  it('groups digits without decimals', () => {
    expect(formatAxisAmount(120000)).toBe('1,20,000')
    expect(formatAxisAmount(-4500)).toBe('-4,500')
    expect(formatAxisAmount(0)).toBe('0')
  })

  it('follows the configured separator switch and locale', () => {
    applyFormatPreferences({ applyComma: false, currency: 'Rupees' })
    expect(formatAxisAmount(120000)).toBe('120000')

    applyFormatPreferences({ currency: 'Dollar' })
    expect(formatAxisAmount(120000)).toBe('120,000')
  })
})
