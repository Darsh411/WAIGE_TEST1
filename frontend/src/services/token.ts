// Single source of truth for auth-token storage.
// Both the Axios interceptor (api.ts) and useAuth read/write through here,
// so there is never a stray localStorage key string floating around the app.

const TOKEN_KEY = 'token'

export const getToken = (): string | null => localStorage.getItem(TOKEN_KEY)

export const setToken = (token: string): void => {
  localStorage.setItem(TOKEN_KEY, token)
}

export const clearToken = (): void => {
  localStorage.removeItem(TOKEN_KEY)
}
