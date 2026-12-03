import { useState, useEffect } from 'react'
import { authService } from '../services/auth.service'
import { getToken, setToken, clearToken } from '../services/token'
import type { LoginRequest } from '../types/auth'

export const useAuth = () => {
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setIsAuthenticated(!!getToken())
    setLoading(false)
  }, [])

  // Calls the login API, stores the returned token, and flips auth state.
  // Throws on failure so the caller can show an error message.
  const login = async (credentials: LoginRequest): Promise<void> => {
    const { access_token } = await authService.login(credentials)
    setToken(access_token)
    setIsAuthenticated(true)
  }

  const logout = () => {
    clearToken()
    // Clear per-session state that should not survive a sign-out — the mood
    // widget's current pick lives here, and any future session-scoped UI
    // state should follow the same pattern.
    try {
      sessionStorage.removeItem('payazzure.mood.current')
    } catch {
      // Storage may be blocked; ignore.
    }
    setIsAuthenticated(false)
  }

  return { isAuthenticated, loading, login, logout }
}
