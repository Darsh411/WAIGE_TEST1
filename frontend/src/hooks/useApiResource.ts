import { useCallback, useEffect, useState } from 'react'
import { isAxiosError } from 'axios'
import type { ApiError } from '../types/api'

// Generic "fetch on mount" hook for read-only API calls. Keeps pages free of
// repetitive loading/error boilerplate.
//
//   const { data, loading, error, reload } = useApiResource(
//     () => employeeService.leaveBalance(params),
//     [params.char_employeeid],   // re-fetch when these change
//     Boolean(params.char_employeeid),  // only fetch once params are ready
//   )

interface ApiResourceState<T> {
  data: T | null
  loading: boolean
  error: string | null
  reload: () => void
}

const messageFrom = (err: unknown): string => {
  if (isAxiosError<ApiError>(err)) {
    const detail = err.response?.data?.detail
    if (typeof detail === 'string') return detail
    if (Array.isArray(detail) && detail[0]?.msg) return detail[0].msg
    return err.message
  }
  return err instanceof Error ? err.message : 'Something went wrong.'
}

export function useApiResource<T>(
  fetcher: () => Promise<T>,
  deps: unknown[],
  enabled = true
): ApiResourceState<T> {
  const [data, setData] = useState<T | null>(null)
  const [loading, setLoading] = useState(enabled)
  const [error, setError] = useState<string | null>(null)
  const [nonce, setNonce] = useState(0)

  const reload = useCallback(() => setNonce((n) => n + 1), [])

  useEffect(() => {
    if (!enabled) {
      setLoading(false)
      return
    }

    let cancelled = false
    setLoading(true)
    setError(null)

    fetcher()
      .then((result) => {
        if (!cancelled) setData(result)
      })
      .catch((err) => {
        if (!cancelled) {
          setData(null)
          setError(messageFrom(err))
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
    // fetcher is intentionally excluded — deps drive re-fetching so callers
    // don't need to memoize the closure.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, nonce, ...deps])

  return { data, loading, error, reload }
}
