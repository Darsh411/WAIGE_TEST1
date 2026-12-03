// In-memory (and session-persisted) log of every API call the app makes.
//
// Wired into the Axios interceptors in api.ts, so it captures traffic from
// every page — not just the diagnostics harness. The buffer survives client-side
// navigation and a page reload (sessionStorage), which matters when debugging a
// failure that only happens on first load.
//
// SECURITY
// ---------
// Request bodies are never captured, so a password typed at the login screen
// is not recorded here. Headers are not captured either, so the Authorization
// bearer never reaches the log.
//
// Response bodies ARE captured, and POST /v1/auth/login answers with the
// access token — which would otherwise copy a live credential into
// sessionStorage, render it on the diagnostics page and travel with any
// exported log. Every logged value is therefore run through redact() below,
// which strips token- and password-shaped fields wherever they appear.
//
// Bodies are also truncated, so a large payslip payload can't blow out the
// storage quota.

export interface ApiLogEntry {
  id: number
  /** ISO timestamp of when the response (or error) landed. */
  time: string
  method: string
  url: string
  params?: unknown
  status: number | null
  ok: boolean
  ms: number
  /** Row count for enveloped responses, when it can be determined. */
  count?: number
  /** Error message for failures. */
  error?: string
  /** Truncated response (or error) body. */
  body?: unknown
}

const MAX_ENTRIES = 200
const STORAGE_KEY = 'payazzure.apiLog'
/** Cap on a single serialized body, in characters. */
const MAX_BODY_CHARS = 4000

let entries: ApiLogEntry[] = []
let nextId = 1
const listeners = new Set<() => void>()

/* Field names whose values must never be written to the log. Matched on the
 * key with separators and case ignored, so `access_token`, `accessToken` and
 * `ACCESS-TOKEN` are all caught. */
const SECRET_KEY =
  /^(access.?token|refresh.?token|id.?token|token|jwt|password|pwd|passwd|secret|api.?key|authorization|auth|client.?secret|otp|pin)$/i

const normalise = (key: string): string => key.replace(/[\s_-]+/g, '')

export const REDACTED = '[redacted]'

/**
 * Deep-copies a value, replacing any secret-shaped field with a placeholder.
 *
 * The whole value is walked rather than special-casing the login URL: tokens
 * turn up in refresh responses and error payloads too, and a rule tied to one
 * endpoint stops working the moment another one returns a credential.
 */
export const redact = (value: unknown, depth = 0): unknown => {
  if (depth > 8 || value === null || typeof value !== 'object') return value
  if (Array.isArray(value)) return value.map((v) => redact(v, depth + 1))

  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    out[k] = SECRET_KEY.test(normalise(k)) ? REDACTED : redact(v, depth + 1)
  }
  return out
}

/** Shrink a body so the log stays small enough for sessionStorage. */
export const truncateBody = (value: unknown): unknown => {
  if (value == null) return value
  if (typeof value === 'string') {
    return value.length > MAX_BODY_CHARS
      ? `${value.slice(0, MAX_BODY_CHARS)}… [truncated ${value.length} chars]`
      : value
  }
  try {
    const text = JSON.stringify(value)
    if (text === undefined) return String(value)
    if (text.length <= MAX_BODY_CHARS) return value
    return `${text.slice(0, MAX_BODY_CHARS)}… [truncated ${text.length} chars]`
  } catch {
    return '[unserializable]'
  }
}

const persist = () => {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(entries))
  } catch {
    // Quota exceeded or storage unavailable (private mode / SSR) — the
    // in-memory log still works, so this is not worth surfacing.
  }
}

const notify = () => listeners.forEach((fn) => fn())

/** Restore any log kept from before a reload. Safe to call more than once. */
export const initApiLog = (): void => {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY)
    if (!raw) return
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return
    entries = parsed as ApiLogEntry[]
    nextId = entries.reduce((max, e) => Math.max(max, e.id ?? 0), 0) + 1
  } catch {
    entries = []
  }
}

export const logApiCall = (entry: Omit<ApiLogEntry, 'id' | 'time'>): void => {
  const full: ApiLogEntry = {
    ...entry,
    // Redaction happens here rather than at each call site, so a new caller
    // cannot forget it.
    params: redact(entry.params),
    body: redact(entry.body),
    id: nextId++,
    time: new Date().toISOString(),
  }
  // Newest first, oldest dropped once the cap is reached.
  entries = [full, ...entries].slice(0, MAX_ENTRIES)
  persist()
  notify()
}

/** Stable reference — safe as a useSyncExternalStore snapshot. */
export const getApiLog = (): ApiLogEntry[] => entries

export const clearApiLog = (): void => {
  entries = []
  try {
    sessionStorage.removeItem(STORAGE_KEY)
  } catch {
    // ignore — see persist()
  }
  notify()
}

export const subscribeApiLog = (listener: () => void): (() => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** The whole log as pretty JSON, for copy-to-clipboard or download. */
export const exportApiLog = (): string => JSON.stringify(entries, null, 2)
