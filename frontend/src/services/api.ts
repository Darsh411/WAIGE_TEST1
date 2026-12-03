import axios, { type InternalAxiosRequestConfig } from 'axios'
import { getToken } from './token'
import { ENDPOINTS } from './endpoints'
import { expireSession } from './sessionExpiry'
import { logApiCall, truncateBody, initApiLog } from './apiLog'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api',
  headers: {
    'Content-Type': 'application/json',
  },
})

// Restore any log kept from before a page reload.
initApiLog()

// Request start times, keyed by config object. A WeakMap keeps the timing out
// of the config itself (which Axios copies around) and lets entries be
// collected once the request settles.
const startTimes = new WeakMap<InternalAxiosRequestConfig, number>()

/** Path without the baseURL, so log lines stay readable. */
const shortUrl = (config?: { url?: string }): string => config?.url ?? '(unknown)'

/** Row count for the standard `{ data: [...] }` envelope, when present. */
const countRows = (body: unknown): number | undefined => {
  const inner = (body as { data?: unknown })?.data
  if (Array.isArray(inner)) return inner.length
  if (Array.isArray(body)) return body.length
  return undefined
}

// Attach the Bearer token to every outgoing request (see API reference §2.5).
api.interceptors.request.use(
  (config) => {
    const token = getToken()
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
    startTimes.set(config, performance.now())
    return config
  },
  (error) => Promise.reject(error)
)

/** The API's wording for a token it no longer accepts. */
const INVALID_CREDENTIALS = 'Could not validate credentials'

// A 401 means the token is expired/invalid (§2.6) — sign the user out and send
// them to the login screen. The API's own "could not validate" detail counts
// too, whatever status carries it. The login call is the exception: there a
// 401 is a wrong password. Every outcome is recorded to the API log.
const isSessionExpiry = (error: {
  config?: { url?: string }
  response?: { status?: number; data?: { detail?: unknown } }
}): boolean =>
  error.config?.url !== ENDPOINTS.auth.login &&
  (error.response?.status === 401 ||
    error.response?.data?.detail === INVALID_CREDENTIALS)

api.interceptors.response.use(
  (response) => {
    // Logging must never break the response path, so every field is read
    // defensively — `config` is always present in practice but not guaranteed.
    const config = response.config as InternalAxiosRequestConfig | undefined
    const started = config ? startTimes.get(config) : undefined
    logApiCall({
      method: (config?.method ?? 'get').toUpperCase(),
      url: shortUrl(config),
      params: config?.params,
      status: response.status,
      ok: true,
      ms: started ? Math.round(performance.now() - started) : 0,
      count: countRows(response.data),
      body: truncateBody(response.data),
    })
    return response
  },
  (error) => {
    const config = error.config as InternalAxiosRequestConfig | undefined
    const started = config ? startTimes.get(config) : undefined
    logApiCall({
      method: (config?.method ?? 'get').toUpperCase(),
      url: shortUrl(config),
      params: config?.params,
      status: error.response?.status ?? null,
      ok: false,
      ms: started ? Math.round(performance.now() - started) : 0,
      error: error.message,
      body: truncateBody(error.response?.data),
    })

    if (isSessionExpiry(error)) {
      expireSession()
    }
    return Promise.reject(error)
  }
)

export default api
