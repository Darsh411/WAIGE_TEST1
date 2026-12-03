import { isAxiosError } from 'axios'
import api from './api'
import { ENDPOINTS } from './endpoints'
import { getEmployeeId } from './session'
import type {
  DeletePayload,
  DeleteResult,
  DescribeResponse,
  ExecutePayload,
  ExecuteResult,
  FormFieldError,
  FormParams,
  FormRow,
  FormSubmitError,
  LookupOption,
  LookupPayload,
  TemplateResponse,
} from '../types/forms'

// The form (write) API. Five endpoints serve every screen that submits:
//
//   POST /v1/template  — a blank /execute body for a form
//   POST /v1/describe  — the form's fields, so a screen can render from them
//   POST /v1/execute   — validate + insert (recordid '0') or update
//   POST /v1/lookup    — the values one field accepts, given its dependencies
//   POST /v1/delete    — remove a record by primary key
//
// These live on the same service as the reads (the attendance-report cURL and
// /execute share a host), so they go through the shared `api` instance and
// therefore the same VITE_API_BASE_URL, JWT interceptor and request log. No
// second base URL to configure or keep in step.
//
// Struct names, one per screen. Keep them here so a screen never carries a
// bare string and the set stays visible in one place.
export const FORMS = {
  shiftChange: 'esssh',
  expenseClaim: 'expcl',
  npsDeclaration: 'npsde',
  vpfDeclaration: 'vpfde',
  leaveRequest: 'lvrqe',
  attendanceRegularization: 'sdreg',
  declareTax: 'taxiv',
  attendancePunch: 'tasth',
} as const

export type FormName = (typeof FORMS)[keyof typeof FORMS]

/** Wraps a single header row as `dc1.row1`, the shape /execute expects. */
export const headerRow = (fields: FormRow): FormParams => ({
  dc1: { row1: fields },
})

/** Wraps grid rows as `dc2.row1`, `dc2.row2`, … alongside a `dc1` header. */
export const gridParams = (header: FormRow, rows: FormRow[]): FormParams => ({
  dc1: { row1: header },
  dc2: Object.fromEntries(rows.map((row, i) => [`row${i + 1}`, row])),
})

/* ─── /v1/lookup response normalisation ───────────────────────────────────
 * The option rows come back in whatever shape the underlying struct has: bare
 * strings, {value,label}, {code,description}, or a single named column such as
 * {shift_code:'WeekOff'}. Every screen wants the same {value,label}, so the
 * reshaping happens once here rather than in each caller.                   */

const normKey = (k: string): string => k.toLowerCase().replace(/[^a-z]/g, '')
const VALUE_KEYS = ['value', 'code', 'id', 'key', 'val']
const LABEL_KEYS = ['label', 'description', 'desc', 'text', 'name', 'caption', 'display']

const toOption = (item: unknown): LookupOption | null => {
  if (typeof item === 'string' || typeof item === 'number') {
    const v = String(item).trim()
    return v ? { value: v, label: v } : null
  }
  if (!item || typeof item !== 'object') return null

  // Only scalar columns can be an option; objects and arrays are metadata.
  const cells = Object.entries(item as Record<string, unknown>).filter(
    ([, v]) => (typeof v === 'string' || typeof v === 'number') && String(v).trim()
  )
  const named = (keys: string[]): string | null => {
    const hit = cells.find(([k]) => keys.includes(normKey(k)))
    return hit ? String(hit[1]).trim() : null
  }

  // A one-column row is the value itself, whatever the column is called.
  const value = named(VALUE_KEYS) ?? (cells[0] ? String(cells[0][1]).trim() : null)
  if (!value) return null
  return { value, label: named(LABEL_KEYS) ?? value }
}

const optionList = (body: unknown): LookupOption[] => {
  const inner = (body as { data?: unknown; options?: unknown }) ?? {}
  const list = Array.isArray(body)
    ? body
    : Array.isArray(inner.data)
      ? inner.data
      : Array.isArray(inner.options)
        ? inner.options
        : []

  // Duplicate values would give a <select> two identical entries and duplicate
  // React keys, so the first spelling of each wins.
  const seen = new Set<string>()
  return list.flatMap((item) => {
    const opt = toOption(item)
    if (!opt || seen.has(opt.value)) return []
    seen.add(opt.value)
    return [opt]
  })
}

/** Reads the errors out of a 422, whichever envelope the API used. */
const errorList = (body: unknown): FormFieldError[] => {
  if (!body || typeof body !== 'object') return []
  // The API has been seen using both `detail` and `errors` for the same shape.
  const list =
    (body as { detail?: unknown }).detail ?? (body as { errors?: unknown }).errors
  if (!Array.isArray(list)) return []

  return list.flatMap((item) => {
    if (!item || typeof item !== 'object') return []
    const row = item as { field?: unknown; message?: unknown; msg?: unknown }
    const field = typeof row.field === 'string' ? row.field : ''
    const message =
      typeof row.message === 'string'
        ? row.message
        : typeof row.msg === 'string'
          ? row.msg
          : ''
    return message ? [{ field, message }] : []
  })
}

/**
 * Turns any /execute failure into something a form can render: per-field
 * messages keyed by field name, plus a sentence for anything unattributed.
 *
 * Grid errors arrive as 'dc1.row2.shiftdate'; the key here is the last segment
 * so a screen can match its own field names, while `raw` keeps the full path
 * for pointing at a specific row.
 */
export const toSubmitError = (err: unknown): FormSubmitError => {
  if (isAxiosError(err)) {
    const raw = errorList(err.response?.data)
    const fields: Record<string, string> = {}
    for (const item of raw) {
      const key = item.field.split('.').pop()?.toLowerCase()
      if (key && !fields[key]) fields[key] = item.message
    }

    const unattributed = raw.filter((r) => !r.field).map((r) => r.message)
    const status = err.response?.status

    /* A 5xx carries no field information — the server failed rather than
     * rejecting a value — so the status is surfaced verbatim. Guessing at a
     * friendlier cause would only mislead whoever has to debug it. */
    const serverText =
      typeof err.response?.data === 'string'
        ? err.response.data.slice(0, 300)
        : ((err.response?.data as { detail?: unknown })?.detail &&
            typeof (err.response?.data as { detail?: unknown }).detail === 'string'
            ? String((err.response?.data as { detail?: string }).detail)
            : null)

    // Only fall back to the generic sentence when an error actually lands on a
    // field the form shows; rules like `dupchk` name no visible field, so their
    // own wording is the only useful thing to display.
    const onAForm = raw.some((r) => r.field && fields[r.field.split('.').pop()!.toLowerCase()])
    const message =
      unattributed[0] ??
      (raw.length > 0
        ? (onAForm && raw.length > 1
            ? 'Please correct the highlighted fields.'
            : raw[0].message)
        : status === 401
          ? 'Your session has expired — sign in again.'
          : status && status >= 500
            ? `The server could not process this request (${status})${
                serverText ? `: ${serverText}` : '.'
              }`
            : serverText ?? err.message)

    return { message, fields, raw }
  }

  return {
    message: err instanceof Error ? err.message : 'Something went wrong.',
    fields: {},
    raw: [],
  }
}

export const formsService = {
  /** Blank submission body for a form — useful to confirm the field set. */
  template: async (name: string): Promise<TemplateResponse> => {
    const { data } = await api.post<TemplateResponse>(ENDPOINTS.forms.template, {
      type: 'form',
      name,
    })
    return data
  },

  /** Field definitions for a form (captions, types, required, options). */
  describe: async (name: string): Promise<DescribeResponse> => {
    const { data } = await api.post<DescribeResponse>(ENDPOINTS.forms.describe, {
      type: 'form',
      name,
    })
    return data
  },

  /**
   * The values one field will accept, narrowed by the fields it depends on.
   * `depends` is flat — `{ shift_date: '2026-08-03' }` limits `shift_code` to
   * the shifts running that day.
   *
   * Returns [] for an unrecognised body rather than throwing: an empty select
   * is recoverable and the caller can fall back, a thrown error takes the
   * screen down. A transport failure still rejects, so callers can tell
   * "no options" from "could not ask".
   */
  lookup: async (
    name: string,
    field: string,
    depends: FormRow = {}
  ): Promise<LookupOption[]> => {
    const payload: LookupPayload = {
      type: 'form',
      name,
      field,
      apiParams: depends,
    }
    const { data } = await api.post<unknown>(ENDPOINTS.forms.lookup, payload)
    return optionList(data)
  },

  /**
   * Submit a form. `recordid` defaults to '0' (insert); pass a real id to
   * update. The username comes from the JWT unless the caller overrides it.
   */
  execute: async (
    name: string,
    apiParams: FormParams,
    options: { recordid?: string; username?: string } = {}
  ): Promise<ExecuteResult> => {
    const payload: ExecutePayload = {
      type: 'form',
      name,
      username: options.username ?? getEmployeeId() ?? undefined,
      recordid: options.recordid ?? '0',
      apiParams,
    }
    const { data } = await api.post<ExecuteResult>(ENDPOINTS.forms.execute, payload)
    return data
  },

  /**
   * Delete a record. Named `remove` because `delete` is a reserved word.
   *
   * `recordid` must be the primary key the API itself sent back — a list index
   * would delete a different row, or one that does not exist.
   */
  remove: async (name: string, recordid: string): Promise<DeleteResult> => {
    const payload: DeletePayload = { type: 'form', name, recordid }
    const { data } = await api.post<DeleteResult>(ENDPOINTS.forms.delete, payload)
    return data
  },

  /**
   * Submit a form that carries file uploads. The envelope goes in a text part
   * named `payload`; each file goes in a part named for its cell, e.g.
   * `dc2.row1.AxpFile_Statement`.
   */
  executeWithFiles: async (
    name: string,
    apiParams: FormParams,
    files: Record<string, File>,
    options: { recordid?: string; username?: string } = {}
  ): Promise<ExecuteResult> => {
    const payload: ExecutePayload = {
      type: 'form',
      name,
      username: options.username ?? getEmployeeId() ?? undefined,
      recordid: options.recordid ?? '0',
      apiParams,
    }

    const body = new FormData()
    body.append('payload', JSON.stringify(payload))
    for (const [part, file] of Object.entries(files)) body.append(part, file)

    // The shared instance defaults to application/json. That default has to be
    // deleted — not set to undefined — or axios keeps it and the request goes
    // out as JSON-typed multipart with no boundary, which the server cannot
    // parse. With no Content-Type set, the browser adds it *with* the boundary.
    const { data } = await api.post<ExecuteResult>(ENDPOINTS.forms.execute, body, {
      headers: { 'Content-Type': null },
      transformRequest: [(payloadBody, headers) => {
        delete headers['Content-Type']
        delete headers['content-type']
        return payloadBody
      }],
    })
    return data
  },
}
