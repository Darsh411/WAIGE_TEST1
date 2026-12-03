// Shared API primitives for the Read Only Employee API.
//
// Most endpoints wrap their payload in a `{ "data": [...] }` envelope
// (reference §4.5). A few (login, health, jobs) return a bare object instead.

export interface DataEnvelope<T> {
  data: T[]
}

// Standard error body (reference §5.3). `request_id` is present on
// database-level failures.
export interface ApiError {
  detail: string | ValidationErrorItem[]
  request_id?: string
}

export interface ValidationErrorItem {
  loc: (string | number)[]
  msg: string
  type: string
}
