import { useCallback, useSyncExternalStore } from 'react'

// Which visual style the app wears.
//
//   'zen'   — the classic look: dark glass, soft radii, blurred panels.
//   'chaos' — neo-brutalist: cream ground, black ink, lime and pink, hard
//             offset shadows, square corners.
//   'waige' — enterprise console, ported from prototypes/mock-screens.html:
//             white ground, near-navy ink, plum primary, crimson tabs,
//             tight radii, hairline rules, flat shadows.
//
// These are skins, not separate apps. Same routes, same pages, same data — the
// class on <body> is the only difference, and theme/chaos.css and
// theme/waige.css do the rest. Stored under the same `pa.theme.*` namespace as
// the other appearance settings, so the choice survives a reload and a
// re-login on the same device.
//
// It lives in a tiny external store rather than context because the top bar
// sets it and any component may read it.

export type UiMode = 'zen' | 'chaos' | 'waige'

const KEY = 'pa.theme.ui'

/** Every non-default mode and the <body> class that turns it on. */
const MODE_CLASS: Record<Exclude<UiMode, 'zen'>, string> = {
  chaos: 'ui-chaos',
  waige: 'ui-waige',
}

const isMode = (v: string | null): v is UiMode =>
  v === 'zen' || v === 'chaos' || v === 'waige'

const read = (): UiMode => {
  try {
    const stored = localStorage.getItem(KEY)
    return isMode(stored) ? stored : 'zen'
  } catch {
    return 'zen'
  }
}

let current: UiMode = read()
const listeners = new Set<() => void>()

const subscribe = (fn: () => void): (() => void) => {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

const getSnapshot = (): UiMode => current

/** Put exactly one skin class on <body>; 'zen' is the bare default. */
const paint = (mode: UiMode): void => {
  for (const [name, cls] of Object.entries(MODE_CLASS)) {
    document.body.classList.toggle(cls, mode === name)
  }
}

export const setUiMode = (mode: UiMode): void => {
  if (mode === current) return
  current = mode
  try {
    localStorage.setItem(KEY, mode)
  } catch {
    /* private browsing — the choice just will not persist */
  }
  paint(mode)
  listeners.forEach((fn) => fn())
}

/** Apply the stored choice before first paint. Called from main.tsx. */
export const initUiMode = (): void => {
  paint(current)
}

export function useUiMode(): [UiMode, (mode: UiMode) => void] {
  const mode = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
  const set = useCallback((next: UiMode) => setUiMode(next), [])
  return [mode, set]
}
