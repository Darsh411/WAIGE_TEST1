// Contracts for the form (write) API — POST /template, /describe, /execute,
// /lookup, /delete.
//
// Everything the read-only API exposes is a GET; these three are the first
// endpoints that create or update records. A "form" is identified by a short
// struct name (`esssh` = shift change, `expcl` = expense claim, `npsde` = NPS,
// `vpfde` = VPF), and its payload is grouped into data containers ("DCs"):
// `dc1` is the header, a second DC holds repeating grid rows.

/** Identifies a screen's backing struct. */
export interface FormRef {
  type: 'form'
  name: string
}

/** One row of a data container: field name → submitted value. */
export type FormRow = Record<string, string>

/** Rows keyed `row1`, `row2`, … */
export type FormRows = Record<string, FormRow>

/** DC name (`dc1`, `dc2`) → its rows. */
export type FormParams = Record<string, FormRows>

/** Body of POST /v1/execute. */
export interface ExecutePayload extends FormRef {
  /** Required by the API unless the X-Username header is sent. */
  username?: string
  /** Omit or '0' to insert; a real primary key updates that record. */
  recordid?: string
  apiParams: FormParams
}

/** Success body of /v1/execute — new record id plus any generated doc number. */
export interface ExecuteResult {
  id?: number
  docno?: string
  [key: string]: unknown
}

/**
 * Body of POST /v1/lookup — the values one field will accept.
 *
 * `apiParams` is FLAT here (`{ shift_date: '2026-08-03' }`), not the dc/row
 * nesting /execute uses: the options depend on sibling values that have no row
 * of their own yet. It carries only the fields this one hangs off.
 */
export interface LookupPayload extends FormRef {
  field: string
  apiParams?: FormRow
}

/** One option from /v1/lookup, normalised to what a <select> needs. */
export interface LookupOption {
  value: string
  label: string
}

/** Body of POST /v1/delete. */
export interface DeletePayload extends FormRef {
  /** The record's primary key. Never an array index — see VPFEntry.recordId. */
  recordid: string
}

/** Success body of /v1/delete. */
export type DeleteResult = Record<string, unknown>

/** One field description from /v1/describe. */
export interface FormField {
  name: string
  caption: string
  type: string
  required: boolean
  maxLength?: number
  order?: number
  /** True when the field is a lookup with a fixed option list. */
  hasOptions?: boolean
  valexpr?: string | null
  [key: string]: unknown
}

/** A data container: `grid: true` means its fields repeat per row. */
export interface FormDc {
  name: string
  grid: boolean
  fields: FormField[]
}

/** Response of /v1/describe. */
export interface DescribeResponse extends FormRef {
  dcs: FormDc[]
}

/** Response of /v1/template — a blank /execute body for this form. */
export interface TemplateResponse extends ExecutePayload {
  [key: string]: unknown
}

/**
 * A validation failure for one field. `field` may be a plain name
 * ('shiftcode') or a grid path ('dc1.row2.shiftdate'), which lets a form point
 * at the exact cell.
 */
export interface FormFieldError {
  field: string
  message: string
}

/** Normalised failure from /execute — see toSubmitError() in forms.service. */
export interface FormSubmitError {
  /** Sentence to show above the form when no field owns the failure. */
  message: string
  /** Field name (last path segment, lowercased) → message. */
  fields: Record<string, string>
  /** Every error exactly as the API reported it, paths intact. */
  raw: FormFieldError[]
}
