import { createContext, useContext } from 'react'
import type { HomePageConfigItem, MenuListItem } from '../types/employee'
import { DEFAULT_PREFS, type UiPreferences } from '../utils/appConfig'

// Dynamic application configuration, fetched once per session:
//
//   GET /v1/employees/home-page-config — card visibility + UI preferences
//   GET /v1/employees/menu-list        — screens the user may reach
//
// Both are advisory: when a call fails or returns nothing, the UI keeps its
// built-in defaults (every card and menu entry visible) so a backend outage
// degrades gracefully instead of emptying the app.

/** What the menu list says about one screen. */
export interface ScreenAccess {
  visible: boolean
  readOnly: boolean
  /** 't' = transaction, 'i' = inquiry/view. Null when the screen is unlisted. */
  type: string | null
  /** Display name from the API, when the screen was found. */
  name: string | null
  /** False when no menu entry matched — the caller is seeing fail-open defaults. */
  listed: boolean
}

export const OPEN_ACCESS: ScreenAccess = {
  visible: true,
  readOnly: false,
  type: null,
  name: null,
  listed: false,
}

export interface AppConfigValue {
  /** Employee-level UI preferences (font, accent, night mode, formats…). */
  prefs: UiPreferences
  /** Raw home-page-config rows, one per card. */
  cards: HomePageConfigItem[]
  /** Raw menu-list rows. */
  menu: MenuListItem[]
  /**
   * False only when the backend explicitly marks the card `hidden = 'T'`.
   * Pass every name the card is known by — the live API misspells some of them
   * ('Aleart', 'Calander') — and any one of them hiding hides the card.
   */
  isCardVisible: (...cardNames: string[]) => boolean
  /**
   * Access rules for a screen. Pass every identifier that could match —
   * screen ids first, then the display label. The first hit wins; if nothing
   * matches, access stays open (see OPEN_ACCESS).
   */
  screenAccess: (...keys: (string | undefined)[]) => ScreenAccess
  /** True while either configuration call is in flight. */
  loading: boolean
  /**
   * Per-endpoint flags. Consumers wait on the one that governs what they draw,
   * so a slow menu-list never holds up the dashboard (and vice versa) — and
   * nothing renders only to disappear a moment later.
   */
  cardsLoading: boolean
  menuLoading: boolean
  error: string | null
  reload: () => void
}

/** Fail-open defaults, used until the provider resolves (or without one). */
export const DEFAULT_APP_CONFIG: AppConfigValue = {
  prefs: DEFAULT_PREFS,
  cards: [],
  menu: [],
  isCardVisible: () => true,
  screenAccess: () => OPEN_ACCESS,
  loading: false,
  cardsLoading: false,
  menuLoading: false,
  error: null,
  reload: () => {},
}

export const AppConfigContext = createContext<AppConfigValue>(DEFAULT_APP_CONFIG)

/**
 * Reads the dynamic configuration. Unlike useEmployee() this never throws —
 * components rendered outside the provider simply get the defaults above.
 */
export const useAppConfig = (): AppConfigValue => useContext(AppConfigContext)
