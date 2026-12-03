import { describe, it, expect, beforeEach } from 'vitest'
import { decodeToken, getEmployeeId, getAccessCode } from './session'
import { setToken } from './token'
import { makeJwt } from '../test/jwt'

// session.ts decodes the employee identity out of the JWT payload without
// verifying the signature. These tests cover the happy path, the fallback
// candidate-claim resolution, and every malformed-token branch that must
// degrade to "not logged in" rather than throwing.

describe('decodeToken', () => {
  beforeEach(() => localStorage.clear())

  it('decodes the payload of a well-formed token', () => {
    const token = makeJwt({ char_employeeid: 'EMP001', access_code: 'AC12' })
    expect(decodeToken(token)).toEqual({
      char_employeeid: 'EMP001',
      access_code: 'AC12',
    })
  })

  it('handles unicode characters in claims', () => {
    const token = makeJwt({ name: 'José Ñoño' })
    expect(decodeToken(token)).toEqual({ name: 'José Ñoño' })
  })

  it('falls back to the stored token when none is passed', () => {
    setToken(makeJwt({ sub: 'EMP999' }))
    expect(decodeToken()).toEqual({ sub: 'EMP999' })
  })

  it('returns null when there is no token at all', () => {
    expect(decodeToken(null as unknown as string)).toBeNull()
    expect(decodeToken('')).toBeNull()
  })

  it('returns null when the token has no payload segment', () => {
    expect(decodeToken('header-only')).toBeNull()
  })

  it('returns null on a payload that is not valid JSON', () => {
    // header . <not-base64-json> . signature
    expect(decodeToken('aaa.$$$notbase64$$$.bbb')).toBeNull()
  })
})

describe('getEmployeeId', () => {
  beforeEach(() => localStorage.clear())

  it('reads the primary char_employeeid claim', () => {
    setToken(makeJwt({ char_employeeid: 'EMP001' }))
    expect(getEmployeeId()).toBe('EMP001')
  })

  it('falls back through candidate claim names in order', () => {
    setToken(makeJwt({ emp_id: 'EMP777' }))
    expect(getEmployeeId()).toBe('EMP777')
  })

  it('falls back to the sub claim last', () => {
    setToken(makeJwt({ sub: 'EMP555' }))
    expect(getEmployeeId()).toBe('EMP555')
  })

  it('coerces a numeric claim to a string', () => {
    setToken(makeJwt({ employee_id: 12345 }))
    expect(getEmployeeId()).toBe('12345')
  })

  it('ignores empty-string claims and continues searching', () => {
    setToken(makeJwt({ char_employeeid: '', employee_id: 'EMP002' }))
    expect(getEmployeeId()).toBe('EMP002')
  })

  it('returns null when no candidate claim is present', () => {
    setToken(makeJwt({ unrelated: 'x' }))
    expect(getEmployeeId()).toBeNull()
  })

  it('returns null when there is no token', () => {
    expect(getEmployeeId()).toBeNull()
  })
})

describe('getAccessCode', () => {
  beforeEach(() => localStorage.clear())

  it('reads the primary access_code claim', () => {
    setToken(makeJwt({ access_code: 'AC-100' }))
    expect(getAccessCode()).toBe('AC-100')
  })

  it('falls back to the aud claim last', () => {
    setToken(makeJwt({ aud: 'AUD-9' }))
    expect(getAccessCode()).toBe('AUD-9')
  })

  it('returns null when no access-code claim is present', () => {
    setToken(makeJwt({ char_employeeid: 'EMP001' }))
    expect(getAccessCode()).toBeNull()
  })
})
