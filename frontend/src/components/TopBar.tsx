import { useState, useCallback, useRef, useEffect, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { NAV_ITEMS, filterNav, flattenNav, searchNav } from '../nav/navItems'
import { useAuth } from '../hooks/useAuth'
import { useEmployee } from '../context/employee-context'
import { useAppConfig } from '../context/app-config-context'
import { employeeService } from '../services/employee.service'
import { employeeInitials } from '../data/employee'
import AppIcon from './AppIcon'
import BrandLogo from './BrandLogo'
import { useUiMode } from '../hooks/useUiMode'
import './TopBar.css'

const FONT_OPTIONS = [
  { value: 'zen', label: 'Aa · Manrope' },
  { value: 'editorial', label: 'Aa · Fraunces · Inter' },
  { value: 'grotesk', label: 'Aa · Grotesk · Plex' },
  { value: 'classic', label: 'Aa · Playfair · Source' },
  { value: 'poppins', label: 'Aa · Poppins' },
  { value: 'dm-sans', label: 'Aa · DM Sans' },
  { value: 'nunito', label: 'Aa · Nunito' },
  { value: 'outfit', label: 'Aa · Outfit' },
  { value: 'jakarta', label: 'Aa · Jakarta Sans' },
  { value: 'raleway', label: 'Aa · Raleway' },
]

const ACCENTS = [
  { key: 'zen', title: 'Violet · Mint', cls: 's-zen' },
  { key: 'ocean', title: 'Ocean — blue · emerald', cls: 's-ocean' },
  { key: 'saffron', title: 'Saffron — orange · amber', cls: 's-saffron' },
  { key: 'gold', title: 'Gold — champagne · bronze', cls: 's-gold' },
  { key: 'maroon', title: 'Maroon — crimson · gold', cls: 's-maroon' },
]

const FS_LABELS = ['A', 'A+', 'A++'] as const
const FS_CLASSES = ['', 'fs-lg', 'fs-xl'] as const
const FS_TITLES = ['default', 'large', 'extra large'] as const

// Locked, cleaner defaults. The user's own choices auto-save and override these.
// 'zen' = the base :root pairing, which is now Manrope (see tokens.css).
const DEFAULT_FONT = 'zen'
const DEFAULT_ACCENT = 'zen'

const LS_KEYS = {
  font: 'pa.theme.font',
  accent: 'pa.theme.accent',
  fs: 'pa.theme.fs',
  light: 'pa.theme.light',
  // Which of the above the user has changed here by hand. Everything else
  // follows the backend's home-page configuration on every load.
  overrides: 'pa.theme.overrides',
} as const

type ThemeSetting = 'font' | 'accent' | 'fs' | 'light'

const readLS = (key: string, fallback: string): string => {
  try {
    return localStorage.getItem(key) ?? fallback
  } catch {
    return fallback
  }
}

const writeLS = (key: string, value: string): void => {
  try {
    localStorage.setItem(key, value)
  } catch {
    /* storage unavailable — settings stay session-only */
  }
}

const readOverrides = (): Set<ThemeSetting> => {
  try {
    const raw = JSON.parse(localStorage.getItem(LS_KEYS.overrides) ?? '[]')
    return new Set(Array.isArray(raw) ? (raw as ThemeSetting[]) : [])
  } catch {
    return new Set()
  }
}

/** Records that the user picked this setting themselves, so it outranks the API. */
const markOverride = (setting: ThemeSetting): void => {
  const set = readOverrides()
  set.add(setting)
  writeLS(LS_KEYS.overrides, JSON.stringify([...set]))
}

export default function TopBar() {
  const [font, setFont] = useState(() => readLS(LS_KEYS.font, DEFAULT_FONT))
  const [accent, setAccent] = useState(() => readLS(LS_KEYS.accent, DEFAULT_ACCENT))
  const [fsIdx, setFsIdx] = useState(() => {
    const n = Number(readLS(LS_KEYS.fs, '0'))
    return Number.isInteger(n) && n >= 0 && n < FS_CLASSES.length ? n : 0
  })
  const [light, setLight] = useState(() => readLS(LS_KEYS.light, 'false') === 'true')
  // Settings the user has picked here by hand; these ignore the backend values.
  const [overrides, setOverrides] = useState<Set<ThemeSetting>>(readOverrides)
  const [menuOpen, setMenuOpen] = useState(false)
  // Appearance controls (font, accent, text size, light/dark) collapse behind a
  // single button so the bar stays quiet until someone wants to change them.
  const [appearanceOpen, setAppearanceOpen] = useState(false)
  // Hover opens the rail without pinning it; the «/» button still pins so the
  // controls stay put while the user is actually adjusting them.
  const [appearanceHover, setAppearanceHover] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()
  const { logout } = useAuth()
  const { employeeName, employeeId, employeeMainId } = useEmployee()
  const { prefs, screenAccess, menu } = useAppConfig()

  /* ─── Global page search ─── */
  const [query, setQuery] = useState('')
  const [searchFocused, setSearchFocused] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)

  // Built from the access-filtered tree, so search offers exactly the pages
  // the sidebar would show — no route the user would be bounced out of.
  const searchIndex = useMemo(
    () => flattenNav(filterNav(NAV_ITEMS, screenAccess, menu.length > 0)),
    [screenAccess, menu.length]
  )
  const results = useMemo(
    () => searchNav(searchIndex, query),
    [searchIndex, query]
  )
  const resultsOpen = searchFocused && results.length > 0

  const goToResult = (r: { path: string }) => {
    navigate(r.path)
    setQuery('')
    setSearchFocused(false)
    setActiveIndex(0)
    // Drop DOM focus as well as the open flag. The result is committed on
    // mousedown (preventDefault), so the input would otherwise stay focused
    // with the list closed — a state where onFocus can no longer fire.
    searchRef.current?.querySelector('input')?.blur()
  }

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setQuery('')
      setSearchFocused(false)
      e.currentTarget.blur()
      return
    }
    if (!resultsOpen) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActiveIndex((i) => (i + 1) % results.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveIndex((i) => (i - 1 + results.length) % results.length)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const chosen = results[activeIndex]
      if (chosen) goToResult(chosen)
    }
  }

  // Clicking anywhere outside dismisses the result list. Blur alone is not
  // enough: focus stays on the input while the user scrolls the page.
  useEffect(() => {
    if (!searchFocused) return
    const onDown = (e: MouseEvent) => {
      if (!searchRef.current?.contains(e.target as Node)) setSearchFocused(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [searchFocused])
  // Profile picture URL — loaded from /employees/profile-image once the
  // employee context resolves. Null while loading or when the file server
  // is offline (documented outage). Falls back to initials.
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null)

  useEffect(() => {
    if (employeeMainId === null) {
      setAvatarUrl(null)
      return
    }
    let cancelled = false
    employeeService
      .profileImage({ num_employeemainid: employeeMainId, ptype: 'profile' })
      .then((url) => {
        if (!cancelled && url) setAvatarUrl(url)
      })
      .catch(() => {
        // File server offline (documented) — silently fall back to initials.
      })
    return () => {
      cancelled = true
    }
  }, [employeeMainId])

  // Chaos/zen visual mode toggle — content APIs stay the same, only the
  // presentation flips. Persisted by the hook.
  const [ui, setUi] = useUiMode()

  // The signed-in employee — name from the profile endpoint, id from the JWT.
  // Falls back to the id until the profile resolves, so it always reflects the
  // current login (never a stale hardcoded user).
  const displayName = employeeName ?? employeeId ?? 'User'
  const initials = employeeInitials(displayName)

  // Theme from the backend — GET /employees/home-page-config supplies `font`,
  // `color`, `night_mode` and `text_size`. Those are defaults: a setting the
  // user has picked here outranks them, on this and every later load.
  // Unrecognised backend values resolve to null and leave the UI alone.
  const effFont = !overrides.has('font') && prefs.font ? prefs.font : font
  const effAccent = !overrides.has('accent') && prefs.accent ? prefs.accent : accent
  const effFsIdx =
    !overrides.has('fs') && prefs.textSizeIdx !== null ? prefs.textSizeIdx : fsIdx
  // night_mode 'T' means dark, which is this app's `light === false`.
  const effLight =
    !overrides.has('light') && prefs.nightMode !== null ? !prefs.nightMode : light

  // Apply each setting to <body> and persist it. Runs on mount (restoring a
  // saved theme after login) and on every change (auto-save).
  useEffect(() => {
    if (effFont === 'zen') delete document.body.dataset.font
    else document.body.dataset.font = effFont
    writeLS(LS_KEYS.font, effFont)
  }, [effFont])

  useEffect(() => {
    if (effAccent === 'zen') delete document.body.dataset.accent
    else document.body.dataset.accent = effAccent
    writeLS(LS_KEYS.accent, effAccent)
  }, [effAccent])

  useEffect(() => {
    document.body.classList.remove('fs-lg', 'fs-xl')
    if (FS_CLASSES[effFsIdx]) document.body.classList.add(FS_CLASSES[effFsIdx])
    writeLS(LS_KEYS.fs, String(effFsIdx))
  }, [effFsIdx])

  useEffect(() => {
    document.body.classList.toggle('light', effLight)
    writeLS(LS_KEYS.light, String(effLight))
  }, [effLight])

  // The profile menu closes on an outside click; the appearance rail does not —
  // it's a collapse control like the sidebar's, so it stays where you left it.
  // Escape collapses both.
  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false)
      }
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setMenuOpen(false)
      setAppearanceOpen(false)
    }
    document.addEventListener('click', handleClick)
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('click', handleClick)
      document.removeEventListener('keydown', handleKey)
    }
  }, [])

  // Each handler records an override, so a manual pick is never overwritten by
  // the home-page configuration — now or on a later load. Cycling toggles step
  // off the *effective* value, so the first click always changes something.
  const claim = useCallback((setting: ThemeSetting) => {
    markOverride(setting)
    setOverrides((prev) => (prev.has(setting) ? prev : new Set(prev).add(setting)))
  }, [])

  const handleFont = useCallback(
    (e: React.ChangeEvent<HTMLSelectElement>) => {
      claim('font')
      setFont(e.target.value)
    },
    [claim]
  )

  const handleAccent = useCallback(
    (key: string) => {
      claim('accent')
      setAccent(key)
    },
    [claim]
  )

  const handleFs = useCallback(() => {
    claim('fs')
    setFsIdx((effFsIdx + 1) % FS_CLASSES.length)
  }, [claim, effFsIdx])

  const handleMode = useCallback(() => {
    claim('light')
    setLight(!effLight)
    // Deliberately no navigation: a light/dark switch recolours the page the
    // user is on and leaves them on it. This used to jump to the dashboard,
    // which lost their place — and any unsaved form state with it.
  }, [claim, effLight])

  /* Skin changes stay on the current page. They used to navigate to the
     dashboard so the new palette could be seen "in its intended context", but
     a theme switch must only recolour what is on screen — being thrown off the
     page mid-task is worse than any render quirk it was avoiding. */
  const handleChaos = useCallback(() => {
    setUi(ui === 'chaos' ? 'zen' : 'chaos')
  }, [ui, setUi])

  const handleSignOut = () => {
    logout()
    navigate('/login', { replace: true })
  }

  return (
    <header className="topbar">
      <div className="topbar-brand">
        <BrandLogo />
        {/* Client logo slot — swap the src for the real asset when provided.
            Kept as a plain img so it can be replaced without any code change. */}
        <img
          className="topbar-client-logo"
          src="/client-logo.svg"
          alt="Client logo"
          title="Client logo"
        />
      </div>
      {/* Global search over the nav tree — every page the signed-in user may
          open is reachable from here. Indexed from the same NAV_ITEMS the
          sidebar renders, filtered through the same menu-list gating, so it
          can never offer a screen the rail would have hidden. */}
      <div className="topbar-search" role="search" ref={searchRef}>
        <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="9" cy="9" r="6" />
          <line x1="14" y1="14" x2="18" y2="18" />
        </svg>
        <input
          type="search"
          className="topbar-search-input"
          placeholder="Search pages…"
          aria-label="Search pages"
          role="combobox"
          aria-expanded={resultsOpen}
          aria-controls="topbar-search-results"
          aria-autocomplete="list"
          aria-activedescendant={
            resultsOpen && results[activeIndex]
              ? `search-opt-${results[activeIndex].id}`
              : undefined
          }
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setActiveIndex(0)
            // Typing always reopens the list. After a result is chosen the
            // input keeps DOM focus while `searchFocused` is false, so onFocus
            // never fires again — without this the bar goes dead for the rest
            // of the page's life and only a click away and back revives it.
            setSearchFocused(true)
          }}
          onFocus={() => setSearchFocused(true)}
          // A click back into an already-focused input must reopen the list
          // too, for the same reason.
          onMouseDown={() => setSearchFocused(true)}
          onKeyDown={handleSearchKeyDown}
        />
        {resultsOpen && (
          <ul
            className="topbar-search-results"
            id="topbar-search-results"
            role="listbox"
          >
            {results.map((r, i) => (
              <li key={r.id} role="presentation">
                <button
                  type="button"
                  id={`search-opt-${r.id}`}
                  role="option"
                  aria-selected={i === activeIndex}
                  className={`topbar-search-result${i === activeIndex ? ' active' : ''}`}
                  // The input's blur would tear the list down before a click
                  // could land, so commit the choice on mousedown instead.
                  onMouseDown={(e) => {
                    e.preventDefault()
                    goToResult(r)
                  }}
                  onMouseEnter={() => setActiveIndex(i)}
                >
                  <span className="topbar-search-result-icon">
                    <AppIcon name={r.icon} size={15} />
                  </span>
                  <span className="topbar-search-result-text">
                    <span className="topbar-search-result-label">{r.label}</span>
                    {r.trail.length > 0 && (
                      <span className="topbar-search-result-trail">
                        {r.trail.join(' › ')}
                      </span>
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {searchFocused && query.trim() !== '' && results.length === 0 && (
          <div className="topbar-search-results topbar-search-empty">
            No page matches “{query.trim()}”
          </div>
        )}
      </div>
      <div className="topbar-right">
        {/* Appearance & accessibility — a rail that slides open, same «/» control
            as the sidebar. Collapsed by default so the bar stays quiet. */}
        <div
          className={`appearance-rail${appearanceOpen || appearanceHover ? ' open' : ''}`}
          onMouseEnter={() => setAppearanceHover(true)}
          onMouseLeave={() => setAppearanceHover(false)}
        >
          <div className="appearance-tools" inert={!(appearanceOpen || appearanceHover)}>
            <select
              className="font-pick"
              onChange={handleFont}
              value={effFont}
              aria-label="Font pairing"
              title="Font pairing"
            >
              {FONT_OPTIONS.map((f) => (
                <option key={f.value} value={f.value}>
                  {f.label}
                </option>
              ))}
            </select>

            <div className="accent-pick" role="radiogroup" aria-label="Accent gradient">
              {ACCENTS.map((a) => (
                <button
                  type="button"
                  key={a.key}
                  className={`swatch ${a.cls}${effAccent === a.key ? ' on' : ''}`}
                  title={a.title}
                  aria-label={a.title}
                  role="radio"
                  aria-checked={effAccent === a.key}
                  onClick={() => handleAccent(a.key)}
                />
              ))}
            </div>

            <button
              type="button"
              className="mode-btn"
              onClick={handleFs}
              aria-label="Text size"
              title={`Text size: ${FS_TITLES[effFsIdx]}`}
            >
              {FS_LABELS[effFsIdx]}
            </button>
          </div>

          <button
            type="button"
            className="appearance-toggle"
            onClick={() => setAppearanceOpen((v) => !v)}
            aria-expanded={appearanceOpen || appearanceHover}
            aria-label={
              appearanceOpen
                ? 'Hide appearance and accessibility controls'
                : 'Show appearance and accessibility controls'
            }
            title={appearanceOpen ? 'Hide appearance' : 'Appearance & accessibility'}
          >
            <AppIcon name="palette" size={16} />
          </button>
        </div>

        {/* Chaos mode toggle — a separate visual style layered on top of the
            current light/dark theme. Data + pages are identical either way;
            only the presentation flips. Independent of the sun/moon button.
            One skin at a time: this and Waige share the same stored setting. */}
        <button
          type="button"
          className={`mode-btn${ui === 'chaos' ? ' is-on' : ''}`}
          onClick={handleChaos}
          aria-label={ui === 'chaos' ? 'Turn off Chaos mode' : 'Turn on Chaos mode'}
          aria-pressed={ui === 'chaos'}
          title={ui === 'chaos' ? 'Turn off Chaos' : 'Turn on Chaos'}
        >
          <AppIcon name="zap" size={16} />
        </button>

        {/* The Waige skin toggle used to sit here. Removed from the top bar on
            request; theme/waige.css and the 'waige' UiMode are untouched, so a
            stored setting still renders and the skin can be re-exposed by
            restoring a button that calls setUi('waige'). */}

        {/* Light/dark stays outside the rail — one click, always reachable.
            Only meaningful in Zen mode; Chaos and Waige each have their own
            single fixed palette, so we hide the toggle in those modes to
            avoid a no-op button. */}
        {ui === 'zen' && (
          <button
            type="button"
            className="mode-btn"
            onClick={handleMode}
            aria-label="Toggle light mode"
            title={effLight ? 'Switch to dark' : 'Switch to light'}
          >
            <AppIcon name={effLight ? 'moon' : 'sun'} size={16} />
          </button>
        )}

        <div className="avatar-wrap" ref={menuRef}>
          <button
            type="button"
            className="avatar"
            onClick={() => setMenuOpen((v) => !v)}
            aria-haspopup="true"
            aria-expanded={menuOpen}
            title={`${displayName}${employeeId ? ` · ${employeeId}` : ''}`}
          >
            {avatarUrl ? (
              <img src={avatarUrl} alt="" className="avatar-img" />
            ) : (
              initials
            )}
          </button>

          {menuOpen && (
            <div className="profile-menu">
              <div className="pm-header">
                <div className="pm-avatar">
                  {avatarUrl ? (
                    <img src={avatarUrl} alt="" className="pm-avatar-img" />
                  ) : (
                    initials
                  )}
                </div>
                <div className="pm-identity">
                  <span className="pm-name">{displayName}</span>
                  <span className="pm-empid">{employeeId ?? '—'}</span>
                </div>
              </div>

              <div className="pm-divider" />

              <button type="button" className="pm-item" onClick={() => { setMenuOpen(false); navigate('/my-profile') }}>
                <span className="pm-icon"><AppIcon name="user" size={14} /></span>
                <span>My Profile</span>
              </button>

              <div className="pm-item pm-info">
                <span className="pm-icon"><AppIcon name="clock" size={14} /></span>
                <div>
                  <div className="pm-meta-label">Last Login</div>
                  <div className="pm-meta-value">15-06-2026 09:30:00</div>
                </div>
              </div>

              <div className="pm-divider" />

              <button type="button" className="pm-item" onClick={() => { setMenuOpen(false) }}>
                <span className="pm-icon"><AppIcon name="key" size={14} /></span>
                <span>Reset Password</span>
              </button>

              <button type="button" className="pm-item pm-signout" onClick={handleSignOut}>
                <span className="pm-icon"><AppIcon name="logout" size={14} /></span>
                <span>Sign Out</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
