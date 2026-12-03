import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest'
import type { InternalAxiosRequestConfig } from 'axios'

// Mock the token module so the interceptors read/clear through our spies rather
// than real localStorage.
vi.mock('./token', () => ({
  getToken: vi.fn(),
  clearToken: vi.fn(),
}))

// The redirect itself is covered in sessionExpiry.test.ts.
vi.mock('./sessionExpiry', () => ({ expireSession: vi.fn() }))

import api from './api'
import { getToken } from './token'
import { expireSession } from './sessionExpiry'
import { ENDPOINTS } from './endpoints'

const mockGetToken = getToken as Mock
const mockExpireSession = expireSession as Mock

// Reach into the registered interceptor handlers to exercise them in isolation.
// axios stores them on `interceptors.<kind>.handlers` as { fulfilled, rejected }.
type Handler<T> = { fulfilled: (v: T) => T; rejected: (e: unknown) => unknown }

const requestHandler = (
  api.interceptors.request as unknown as { handlers: Handler<InternalAxiosRequestConfig>[] }
).handlers[0]

const responseHandler = (
  api.interceptors.response as unknown as { handlers: Handler<unknown>[] }
).handlers[0]

const makeConfig = (): InternalAxiosRequestConfig =>
  ({ headers: {} }) as InternalAxiosRequestConfig

describe('api instance', () => {
  it('is configured with an /api base URL and JSON content type', () => {
    // baseURL comes from VITE_API_BASE_URL (default http://localhost:3000/api);
    // assert the shape rather than a specific host so the test is env-agnostic.
    expect(api.defaults.baseURL).toMatch(/\/api$/)
    expect(api.defaults.headers['Content-Type']).toBe('application/json')
  })
})

describe('request interceptor', () => {
  beforeEach(() => vi.clearAllMocks())

  it('attaches a Bearer token when one is stored', () => {
    mockGetToken.mockReturnValue('tok-123')
    const config = requestHandler.fulfilled(makeConfig())
    expect(config.headers.Authorization).toBe('Bearer tok-123')
  })

  it('leaves the Authorization header unset when there is no token', () => {
    mockGetToken.mockReturnValue(null)
    const config = requestHandler.fulfilled(makeConfig())
    expect(config.headers.Authorization).toBeUndefined()
  })

  it('rejects request errors without swallowing them', async () => {
    const err = new Error('boom')
    await expect(requestHandler.rejected(err)).rejects.toBe(err)
  })
})

describe('response interceptor', () => {
  beforeEach(() => vi.clearAllMocks())

  it('passes successful responses straight through', () => {
    const response = { status: 200, data: { ok: true } }
    expect(responseHandler.fulfilled(response)).toBe(response)
  })

  it('expires the session and re-rejects on a 401', async () => {
    const err = { response: { status: 401 } }
    await expect(responseHandler.rejected(err)).rejects.toBe(err)
    expect(mockExpireSession).toHaveBeenCalledOnce()
  })

  it("expires the session on the API's invalid-credentials detail", async () => {
    const err = {
      response: { status: 403, data: { detail: 'Could not validate credentials' } },
    }
    await expect(responseHandler.rejected(err)).rejects.toBe(err)
    expect(mockExpireSession).toHaveBeenCalledOnce()
  })

  it('leaves a 401 from the login call alone — that is a wrong password', async () => {
    const err = { config: { url: ENDPOINTS.auth.login }, response: { status: 401 } }
    await expect(responseHandler.rejected(err)).rejects.toBe(err)
    expect(mockExpireSession).not.toHaveBeenCalled()
  })

  it('does not expire the session on other errors', async () => {
    const err = { response: { status: 500 } }
    await expect(responseHandler.rejected(err)).rejects.toBe(err)
    expect(mockExpireSession).not.toHaveBeenCalled()
  })

  it('does not expire the session on a network error with no response', async () => {
    const err = { message: 'Network Error' }
    await expect(responseHandler.rejected(err)).rejects.toBe(err)
    expect(mockExpireSession).not.toHaveBeenCalled()
  })
})
