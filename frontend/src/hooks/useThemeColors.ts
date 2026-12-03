import { useEffect, useState } from 'react'
import { cssVar } from '../theme/utils'

/**
 * Theme tokens resolved to concrete colours, kept current as the theme changes.
 *
 * Recharts paints to SVG attributes and cannot read a CSS variable, so charts
 * need real colour strings. The theme is switched by toggling classes and data
 * attributes on <body> (light/dark, skin, accent), so a MutationObserver on
 * those re-reads the tokens whenever any of them flips.
 *
 * `fallbacks` maps each token (e.g. '--muted') to the colour used when the
 * token is unset. Pass a module-level constant so the effect doesn't re-run.
 */
export function useThemeColors<T extends string>(
  fallbacks: Record<T, string>
): Record<T, string> {
  const read = () => {
    const next = {} as Record<T, string>
    for (const token of Object.keys(fallbacks) as T[]) {
      next[token] = cssVar(token) || fallbacks[token]
    }
    return next
  }

  const [colors, setColors] = useState(read)

  useEffect(() => {
    const update = () => {
      const next = read()
      // Skip the re-render when an unrelated body attribute changed.
      setColors((prev) =>
        (Object.keys(next) as T[]).every((k) => prev[k] === next[k]) ? prev : next
      )
    }
    const observer = new MutationObserver(update)
    observer.observe(document.body, { attributes: true })
    return () => observer.disconnect()
    // read closes over `fallbacks` only, which callers keep stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fallbacks])

  return colors
}
