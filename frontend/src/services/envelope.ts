// Response-envelope helpers.
//
// The API is not consistent about how it wraps a payload: most endpoints use
// `{ data: [...] }`, some return a bare array, and a few return a single bare
// object where a list was expected. Rather than each service guessing, both
// shapes are normalised here.
//
// These were private to employee.service.ts until payroll.service.ts needed the
// same behaviour for the newly added read APIs.

/** Unwraps the `{ data: ... }` envelope when present, otherwise passes through. */
const inner = (body: unknown): unknown =>
  body != null && typeof body === 'object' && 'data' in (body as object)
    ? (body as { data: unknown }).data
    : body

/**
 * First record for single-record endpoints.
 * Accepts `{data:{}}`, `{data:[]}`, a bare object or a bare array.
 */
export const unwrapOne = <T>(body: unknown): T | null => {
  const v = inner(body)
  if (Array.isArray(v)) return (v[0] as T) ?? null
  return v != null && typeof v === 'object' ? (v as T) : null
}

/**
 * Row list for collection endpoints. A single object is promoted to a
 * one-element array so a caller can always map over the result.
 */
export const unwrapMany = <T>(body: unknown): T[] => {
  const v = inner(body)
  if (Array.isArray(v)) return v as T[]
  return v != null && typeof v === 'object' ? [v as T] : []
}
