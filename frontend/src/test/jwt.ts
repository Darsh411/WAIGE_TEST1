// Test helper: build an unsigned JWT-shaped string with the given claims.
//
// session.ts only reads the payload segment (it never verifies the signature),
// so a base64url-encoded payload between two throwaway segments is enough to
// exercise decodeToken / getEmployeeId / getAccessCode.

// UTF-8-encode before base64 so non-Latin1 claims survive the round-trip,
// mirroring how a real JWT payload is byte-encoded (session.ts decodes it back
// via atob + percent-decoding).
const base64url = (input: string): string => {
  const utf8 = encodeURIComponent(input).replace(/%([0-9A-F]{2})/g, (_, hex) =>
    String.fromCharCode(parseInt(hex, 16))
  )
  return btoa(utf8).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export const makeJwt = (claims: Record<string, unknown>): string => {
  const header = base64url(JSON.stringify({ alg: 'none', typ: 'JWT' }))
  const payload = base64url(JSON.stringify(claims))
  return `${header}.${payload}.signature`
}
