import { describe, it, expect } from 'vitest'
import { getToken, setToken, clearToken } from './token'

// token.ts is the single source of truth for auth-token storage. These tests
// pin the localStorage key ('token') and the read/write/remove contract that
// both the Axios interceptor and useAuth depend on.

describe('token storage', () => {
  it('returns null when no token is stored', () => {
    expect(getToken()).toBeNull()
  })

  it('stores a token under the "token" key and reads it back', () => {
    setToken('abc.def.ghi')
    expect(getToken()).toBe('abc.def.ghi')
    expect(localStorage.getItem('token')).toBe('abc.def.ghi')
  })

  it('overwrites an existing token', () => {
    setToken('first')
    setToken('second')
    expect(getToken()).toBe('second')
  })

  it('clears the stored token', () => {
    setToken('abc')
    clearToken()
    expect(getToken()).toBeNull()
    expect(localStorage.getItem('token')).toBeNull()
  })

  it('clearing when nothing is stored is a no-op', () => {
    expect(() => clearToken()).not.toThrow()
    expect(getToken()).toBeNull()
  })
})
