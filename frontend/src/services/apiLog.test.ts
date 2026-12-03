import { describe, it, expect, beforeEach, vi } from 'vitest'
import {
  logApiCall,
  getApiLog,
  clearApiLog,
  subscribeApiLog,
  exportApiLog,
  truncateBody,
  initApiLog,
} from './apiLog'

const entry = (over: Partial<Parameters<typeof logApiCall>[0]> = {}) => ({
  method: 'GET',
  url: '/v1/employees/tasks',
  status: 200,
  ok: true,
  ms: 12,
  ...over,
})

beforeEach(() => {
  clearApiLog()
  sessionStorage.clear()
})

describe('apiLog buffer', () => {
  it('records newest first', () => {
    logApiCall(entry({ url: '/first' }))
    logApiCall(entry({ url: '/second' }))

    expect(getApiLog().map((e) => e.url)).toEqual(['/second', '/first'])
  })

  it('stamps each entry with a unique id and a timestamp', () => {
    logApiCall(entry())
    logApiCall(entry())

    const [a, b] = getApiLog()
    expect(a.id).not.toBe(b.id)
    expect(a.time).toMatch(/^\d{4}-\d{2}-\d{2}T/)
  })

  it('caps the buffer at 200 entries, dropping the oldest', () => {
    for (let i = 0; i < 205; i++) logApiCall(entry({ url: `/r${i}` }))

    const log = getApiLog()
    expect(log).toHaveLength(200)
    expect(log[0].url).toBe('/r204')
    // The five oldest fell off the end.
    expect(log.some((e) => e.url === '/r4')).toBe(false)
  })

  it('clear empties the buffer', () => {
    logApiCall(entry())
    clearApiLog()
    expect(getApiLog()).toEqual([])
  })

  it('notifies subscribers and stops after unsubscribe', () => {
    const listener = vi.fn()
    const unsubscribe = subscribeApiLog(listener)

    logApiCall(entry())
    expect(listener).toHaveBeenCalledTimes(1)

    unsubscribe()
    logApiCall(entry())
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('exports the log as pretty JSON', () => {
    logApiCall(entry({ url: '/only' }))
    const parsed = JSON.parse(exportApiLog())
    expect(parsed[0].url).toBe('/only')
  })
})

describe('apiLog persistence', () => {
  it('restores entries written before a reload', () => {
    logApiCall(entry({ url: '/persisted' }))

    // Simulate a reload: drop the in-memory copy, then re-init from storage.
    clearApiLog()
    sessionStorage.setItem(
      'payazzure.apiLog',
      JSON.stringify([{ id: 7, time: '2026-07-23T10:00:00.000Z', url: '/persisted' }])
    )
    initApiLog()

    expect(getApiLog()[0].url).toBe('/persisted')
  })

  it('falls back to an empty log when storage holds junk', () => {
    sessionStorage.setItem('payazzure.apiLog', 'not json')
    initApiLog()
    expect(getApiLog()).toEqual([])
  })
})

describe('truncateBody', () => {
  it('passes small values through unchanged', () => {
    const body = { data: [{ a: 1 }] }
    expect(truncateBody(body)).toBe(body)
  })

  it('truncates an oversized string', () => {
    const result = truncateBody('x'.repeat(5000)) as string
    expect(result.length).toBeLessThan(5000)
    expect(result).toContain('truncated')
  })

  it('truncates an oversized object into a string marker', () => {
    const big = { rows: Array.from({ length: 2000 }, (_, i) => ({ i })) }
    const result = truncateBody(big)
    expect(typeof result).toBe('string')
    expect(result as string).toContain('truncated')
  })

  it('preserves null and undefined', () => {
    expect(truncateBody(null)).toBeNull()
    expect(truncateBody(undefined)).toBeUndefined()
  })
})
