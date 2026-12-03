import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest'

vi.mock('./api', () => ({
  default: { get: vi.fn(), post: vi.fn() },
}))

import { authService } from './auth.service'
import api from './api'
import { ENDPOINTS } from './endpoints'
import type { LoginRequest } from '../types/auth'

const post = api.post as Mock

describe('authService.login', () => {
  beforeEach(() => vi.clearAllMocks())

  const credentials: LoginRequest = {
    access_code: 'AC1',
    username: 'jdoe',
    password: 'secret',
  }

  it('POSTs credentials to the login endpoint and returns the token payload', async () => {
    post.mockResolvedValue({
      data: { access_token: 'tok-abc', token_type: 'bearer' },
    })

    const result = await authService.login(credentials)

    expect(post).toHaveBeenCalledWith(ENDPOINTS.auth.login, credentials)
    expect(result).toEqual({ access_token: 'tok-abc', token_type: 'bearer' })
  })

  it('propagates errors from the API', async () => {
    post.mockRejectedValue(new Error('401 Unauthorized'))
    await expect(authService.login(credentials)).rejects.toThrow('401 Unauthorized')
  })
})
