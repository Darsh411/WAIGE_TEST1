import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { clearSessionExpired, expireSession, wasSessionExpired } from './sessionExpiry'
import { getToken, setToken } from './token'

const assign = vi.fn()
const at = (pathname: string) => vi.stubGlobal('location', { pathname, assign })

describe('expireSession', () => {
  beforeEach(() => {
    sessionStorage.clear()
    setToken('tok-123')
  })
  afterEach(() => vi.unstubAllGlobals())

  it('drops the token and sends the user to the login page', () => {
    at('/payroll-reports/it-computation')

    expireSession()

    expect(getToken()).toBeNull()
    expect(assign).toHaveBeenCalledWith('/login')
    expect(wasSessionExpired()).toBe(true)
  })

  it('stays put when the user is already signing in', () => {
    at('/login/password')

    expireSession()

    expect(getToken()).toBeNull()
    expect(assign).not.toHaveBeenCalled()
    expect(wasSessionExpired()).toBe(false)
  })

  it('forgets the expiry once the login page has shown it', () => {
    at('/dashboard')
    expireSession()

    clearSessionExpired()

    expect(wasSessionExpired()).toBe(false)
  })
})
