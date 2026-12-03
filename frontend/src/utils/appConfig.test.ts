import { describe, it, expect } from 'vitest'
import {
  DEFAULT_PREFS,
  indexMenu,
  isFalse,
  isTrue,
  toAccentToken,
  toCurrencySymbol,
  toFontToken,
  toHiddenCards,
  toTextSizeIndex,
  toUiPreferences,
} from './appConfig'
import type { HomePageConfigItem, MenuListItem } from '../types/employee'

// The sample payload from the API note, with the two documented cards.
const row = (over: Partial<HomePageConfigItem> = {}): HomePageConfigItem => ({
  cards: 'Welcome Card',
  hidden: 'F',
  font: 'POPPINS',
  color: 'Maroon',
  night_mode: 'T',
  text_size: 'default',
  chat_bot: 'T',
  currency: 'Rupees',
  decimal: 2,
  apply_coma: 'T',
  date_format: 'DD/MM/YYYY',
  ...over,
})

describe('T/F flags', () => {
  it('reads the documented and the legacy spellings', () => {
    expect(isTrue('T')).toBe(true)
    expect(isTrue('t')).toBe(true)
    expect(isTrue('true')).toBe(true)
    expect(isTrue('F')).toBe(false)
    expect(isTrue(undefined)).toBe(false)
    expect(isFalse('F')).toBe(true)
    expect(isFalse('f')).toBe(true)
    // A missing flag is "not specified", not "false".
    expect(isFalse(undefined)).toBe(false)
  })
})

describe('value mappers', () => {
  it('maps fonts, colours and text sizes onto this app’s tokens', () => {
    expect(toFontToken('POPPINS')).toBe('poppins')
    expect(toFontToken('DM Sans')).toBe('dm-sans')
    expect(toFontToken('Manrope')).toBe('zen')
    expect(toAccentToken('Maroon')).toBe('maroon')
    expect(toAccentToken('Violet')).toBe('zen')
    expect(toTextSizeIndex('default')).toBe(0)
    expect(toTextSizeIndex('large')).toBe(1)
    expect(toTextSizeIndex('extra large')).toBe(2)
    expect(toCurrencySymbol('Rupees')).toBe('₹')
  })

  it('returns null for values it does not recognise, so the UI is left alone', () => {
    expect(toFontToken('Comic Sans')).toBeNull()
    expect(toAccentToken('Chartreuse')).toBeNull()
    expect(toTextSizeIndex('gigantic')).toBeNull()
    expect(toCurrencySymbol('Doubloons')).toBeNull()
  })
})

describe('toUiPreferences', () => {
  it('reads the employee preferences off the first row', () => {
    expect(toUiPreferences([row(), row({ cards: 'Alert' })])).toEqual({
      font: 'poppins',
      accent: 'maroon',
      nightMode: true,
      textSizeIdx: 0,
      chatBot: true,
      currency: 'Rupees',
      currencySymbol: '₹',
      decimals: 2,
      applyComma: true,
      dateFormat: 'DD/MM/YYYY',
    })
  })

  it('falls back to the built-in defaults when the config is unavailable', () => {
    expect(toUiPreferences([])).toBe(DEFAULT_PREFS)
    expect(toUiPreferences(null)).toBe(DEFAULT_PREFS)
  })

  it('honours night mode off, the chatbot switch and formatting flags', () => {
    const prefs = toUiPreferences([
      row({
        night_mode: 'F',
        chat_bot: 'F',
        apply_coma: 'F',
        decimal: '0',
        date_format: 'MM-DD-YYYY',
      }),
    ])
    expect(prefs.nightMode).toBe(false)
    expect(prefs.chatBot).toBe(false)
    expect(prefs.applyComma).toBe(false)
    expect(prefs.decimals).toBe(0)
    expect(prefs.dateFormat).toBe('MM-DD-YYYY')
  })

  it('ignores an out-of-range decimal count', () => {
    expect(toUiPreferences([row({ decimal: 99 })]).decimals).toBe(2)
    expect(toUiPreferences([row({ decimal: 'abc' })]).decimals).toBe(2)
  })
})

describe('toHiddenCards', () => {
  it('collects only the cards marked hidden', () => {
    const hidden = toHiddenCards([
      row({ cards: 'Welcome Card', hidden: 'F' }),
      row({ cards: 'Alert', hidden: 'T' }),
    ])
    expect(hidden?.has('alert')).toBe(true)
    expect(hidden?.has('welcomecard')).toBe(false)
  })

  it('returns null when the config is unavailable, so every card shows', () => {
    expect(toHiddenCards([])).toBeNull()
    expect(toHiddenCards(null)).toBeNull()
  })
})

describe('indexMenu', () => {
  const rows: MenuListItem[] = [
    {
      responsility: 'ESS_USER',
      screen_id: 'LEAVE_REQUEST',
      screen_name: 'Leave Request',
      screen_type: 'i',
      visibility: 'T',
      read_only: 'F',
    },
  ]

  it('indexes each screen by id and by name, ignoring case and separators', () => {
    const idx = indexMenu(rows)
    expect(idx?.get('leaverequest')?.screen_id).toBe('LEAVE_REQUEST')
    // Both the id (LEAVE_REQUEST) and the name (Leave Request) normalise alike.
    expect(idx?.size).toBe(1)
  })

  it('returns null for an empty response', () => {
    expect(indexMenu([])).toBeNull()
  })
})
