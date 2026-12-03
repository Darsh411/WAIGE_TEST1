import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest'

// Health endpoints live at the domain ROOT (outside `/api`), so the service
// strips the trailing `/api` from the base URL for these calls only. The mock
// must expose `defaults.baseURL` for that logic to run.
vi.mock('./api', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    defaults: { baseURL: 'http://localhost:3000/api' },
  },
}))

import { healthService } from './health.service'
import api from './api'
import { ENDPOINTS } from './endpoints'

const get = api.get as Mock

const ROOT = { baseURL: 'http://localhost:3000' }

beforeEach(() => vi.clearAllMocks())

describe('healthService.health (§8.1)', () => {
  it('GETs /health against the root base URL', async () => {
    get.mockResolvedValue({ data: { status: 'UP' } })

    const result = await healthService.health()

    expect(get).toHaveBeenCalledWith(ENDPOINTS.health.health, ROOT)
    expect(result).toEqual({ status: 'UP' })
  })
})

describe('healthService.ready (§8.2)', () => {
  it('GETs /ready against the root base URL', async () => {
    get.mockResolvedValue({ data: { status: 'READY' } })

    const result = await healthService.ready()

    expect(get).toHaveBeenCalledWith(ENDPOINTS.health.ready, ROOT)
    expect(result).toEqual({ status: 'READY' })
  })
})

describe('healthService.readyRmq (§8.3)', () => {
  it('GETs /ready/rmq against the root base URL', async () => {
    get.mockResolvedValue({ data: { status: 'DISABLED' } })

    const result = await healthService.readyRmq()

    expect(get).toHaveBeenCalledWith(ENDPOINTS.health.readyRmq, ROOT)
    expect(result).toEqual({ status: 'DISABLED' })
  })

  it('propagates errors', async () => {
    get.mockRejectedValue(new Error('503'))
    await expect(healthService.readyRmq()).rejects.toThrow('503')
  })
})
