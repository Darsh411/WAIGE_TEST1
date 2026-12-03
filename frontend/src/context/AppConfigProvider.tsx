import { useCallback, useMemo, type ReactNode } from 'react'
import { employeeService } from '../services/employee.service'
import { useApiResource } from '../hooks/useApiResource'
import { applyFormatPreferences } from '../components/reports/format'
import {
  indexMenu,
  isTrue,
  normKey,
  toHiddenCards,
  toUiPreferences,
} from '../utils/appConfig'
import {
  AppConfigContext,
  OPEN_ACCESS,
  type AppConfigValue,
  type ScreenAccess,
} from './app-config-context'
import type { HomePageConfigItem, MenuListItem } from '../types/employee'

// Fetches the two dynamic-configuration endpoints once per session and shares
// the result through AppConfigContext. Both are JWT-identified and take no
// query parameters, so they can run as soon as the user is authenticated —
// no need to wait for the employee context.

export function AppConfigProvider({ children }: { children: ReactNode }) {
  const {
    data: cardData,
    loading: cardsLoading,
    error: cardsError,
    reload: reloadCards,
  } = useApiResource<HomePageConfigItem[]>(
    () => employeeService.homePageConfig(),
    []
  )

  const {
    data: menuData,
    loading: menuLoading,
    error: menuError,
    reload: reloadMenu,
  } = useApiResource<MenuListItem[]>(() => employeeService.menuList(), [])

  const prefs = useMemo(() => toUiPreferences(cardData), [cardData])
  const hiddenCards = useMemo(() => toHiddenCards(cardData), [cardData])
  const menuIndex = useMemo(() => indexMenu(menuData), [menuData])

  // Currency/decimal/separator/date preferences feed the shared formatters, so
  // every page that already uses formatAmount/formatDate picks them up.
  // Applied during render rather than in an effect: the formatters are plain
  // module functions, so children must see the right configuration on their
  // first paint, not one render later.
  applyFormatPreferences(prefs)

  const isCardVisible = useCallback(
    (...cardNames: string[]): boolean =>
      hiddenCards === null || !cardNames.some((n) => hiddenCards.has(normKey(n))),
    [hiddenCards]
  )

  const screenAccess = useCallback(
    (...keys: (string | undefined)[]): ScreenAccess => {
      if (!menuIndex) return OPEN_ACCESS
      for (const key of keys) {
        if (!key) continue
        const row = menuIndex.get(normKey(key))
        if (!row) continue
        return {
          visible: isTrue(row.visibility),
          readOnly: isTrue(row.read_only),
          type: row.screen_type ?? null,
          name: row.screen_name ?? null,
          listed: true,
        }
      }
      // Screen not in the response: the backend has not published ids for
      // every screen yet, so unlisted screens stay reachable.
      return OPEN_ACCESS
    },
    [menuIndex]
  )

  const reload = useCallback(() => {
    reloadCards()
    reloadMenu()
  }, [reloadCards, reloadMenu])

  const value = useMemo<AppConfigValue>(
    () => ({
      prefs,
      cards: cardData ?? [],
      menu: menuData ?? [],
      isCardVisible,
      screenAccess,
      loading: cardsLoading || menuLoading,
      cardsLoading,
      menuLoading,
      error: cardsError ?? menuError,
      reload,
    }),
    [
      prefs,
      cardData,
      menuData,
      isCardVisible,
      screenAccess,
      cardsLoading,
      menuLoading,
      cardsError,
      menuError,
      reload,
    ]
  )

  return (
    <AppConfigContext.Provider value={value}>{children}</AppConfigContext.Provider>
  )
}
