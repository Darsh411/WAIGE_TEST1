// Contracts for the authentication API.
// Mirrors POST /api/v1/auth/login from the API reference (Chapter 2).

export interface LoginRequest {
  access_code: string
  username: string
  password: string
}

export interface LoginResponse {
  access_token: string
  token_type: string
}
