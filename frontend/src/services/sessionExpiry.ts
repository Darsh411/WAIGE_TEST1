import { clearToken } from './token'

// What happens when the API says the session is no longer valid.
//
// Clearing the token alone is not enough: nothing re-renders the route guard,
// so the page stayed up and showed the API's "Could not validate credentials".
// The redirect is a full page load rather than a router navigation — the API
// clients have no router, and a reload also drops every piece of the previous
// employee's in-memory state.

const EXPIRED_KEY = 'payazzure.session.expired'
const LOGIN_PATH = '/login'

/** Signs the user out and sends them to the login page. */
export const expireSession = (): void => {
  clearToken()
  // Already signing in: a 401 here is a wrong password, not a timeout.
  if (window.location.pathname.startsWith(LOGIN_PATH)) return
  sessionStorage.setItem(EXPIRED_KEY, '1')
  window.location.assign(LOGIN_PATH)
}

/** True when the login page was reached through `expireSession`. */
export const wasSessionExpired = (): boolean =>
  sessionStorage.getItem(EXPIRED_KEY) === '1'

export const clearSessionExpired = (): void => {
  sessionStorage.removeItem(EXPIRED_KEY)
}
