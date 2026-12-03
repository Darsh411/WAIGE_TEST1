import { describe, it, expect, vi } from 'vitest'
import { renderHook, waitFor, act } from '@testing-library/react'
import { useApiResource } from './useApiResource'

// useApiResource is the shared "fetch on mount" hook. These tests cover the four
// states (loading → data / error), the `enabled` gate, re-fetch on reload() and
// on dependency change, and the Axios-error message extraction.

describe('useApiResource', () => {
  it('starts loading, then exposes the resolved data', async () => {
    const fetcher = vi.fn().mockResolvedValue({ value: 42 })
    const { result } = renderHook(() => useApiResource(fetcher, []))

    expect(result.current.loading).toBe(true)
    expect(result.current.data).toBeNull()

    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.data).toEqual({ value: 42 })
    expect(result.current.error).toBeNull()
    expect(fetcher).toHaveBeenCalledOnce()
  })

  it('captures a plain Error message on rejection', async () => {
    const fetcher = vi.fn().mockRejectedValue(new Error('kaboom'))
    const { result } = renderHook(() => useApiResource(fetcher, []))

    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.data).toBeNull()
    expect(result.current.error).toBe('kaboom')
  })

  it('extracts a string `detail` from an Axios error body', async () => {
    const axiosErr = {
      isAxiosError: true,
      message: 'Request failed',
      response: { data: { detail: 'Employee not found' } },
    }
    const fetcher = vi.fn().mockRejectedValue(axiosErr)
    const { result } = renderHook(() => useApiResource(fetcher, []))

    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.error).toBe('Employee not found')
  })

  it('extracts the first validation-error msg from an Axios error body', async () => {
    const axiosErr = {
      isAxiosError: true,
      message: 'Unprocessable',
      response: {
        data: { detail: [{ loc: ['query', 'x'], msg: 'field required', type: 'missing' }] },
      },
    }
    const fetcher = vi.fn().mockRejectedValue(axiosErr)
    const { result } = renderHook(() => useApiResource(fetcher, []))

    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.error).toBe('field required')
  })

  it('does not fetch when disabled and reports not-loading', async () => {
    const fetcher = vi.fn().mockResolvedValue('x')
    const { result } = renderHook(() => useApiResource(fetcher, [], false))

    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(fetcher).not.toHaveBeenCalled()
    expect(result.current.data).toBeNull()
  })

  it('re-fetches when reload() is called', async () => {
    const fetcher = vi.fn().mockResolvedValue('ok')
    const { result } = renderHook(() => useApiResource(fetcher, []))

    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(fetcher).toHaveBeenCalledTimes(1)

    act(() => result.current.reload())

    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2))
  })

  it('re-fetches when a dependency changes', async () => {
    const fetcher = vi.fn().mockResolvedValue('ok')
    let dep = 'a'
    const { rerender } = renderHook(() => useApiResource(fetcher, [dep]))

    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(1))

    dep = 'b'
    rerender()

    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2))
  })

  it('ignores a resolved fetch after unmount (no state update)', async () => {
    let resolve!: (v: string) => void
    const fetcher = vi.fn(() => new Promise<string>((r) => (resolve = r)))
    const { unmount } = renderHook(() => useApiResource(fetcher, []))

    unmount()
    // Resolving after unmount must not throw or warn about setState on unmounted.
    await act(async () => {
      resolve('late')
    })
    expect(fetcher).toHaveBeenCalledOnce()
  })
})
