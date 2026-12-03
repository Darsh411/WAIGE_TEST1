import api from './api'
import { ENDPOINTS } from './endpoints'
import type { LoginRequest, LoginResponse } from '../types/auth'

// Auth API calls. This is the reference pattern for every service module:
//   1. import the shared `api` (Axios) instance
//   2. reference paths from ENDPOINTS
//   3. type the request + response
//   4. return `response.data` (unwrapped) so callers get clean values
//
// Teammates: copy this shape into employee.service.ts, payroll.service.ts, etc.

export const authService = {
  login: async (payload: LoginRequest): Promise<LoginResponse> => {
    const { data } = await api.post<LoginResponse>(ENDPOINTS.auth.login, payload)
    return data
  },
}
