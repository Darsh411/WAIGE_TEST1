/**
 * What may be attached to a form: PDF, and nothing else.
 *
 * Every upload in the app is a supporting document — a receipt, a proof, a
 * bill, a scanned form — and payroll requires them all in one archivable
 * format, so images and Office files are not accepted. The list is here
 * rather than repeated per page so one edit changes every form.
 *
 * The `accept` attribute alone is NOT enough: it filters the OS picker, but a
 * drag-and-drop bypasses it entirely and a determined user can switch the
 * picker back to "All files". Anything that takes a file must therefore run it
 * through `validateUpload` as well.
 */

/** Extensions we accept, lower-case and dot-prefixed. */
export const ALLOWED_EXTENSIONS = ['.pdf'] as const

/**
 * Value for an <input type="file"> accept attribute. Carries the MIME type as
 * well as the extension: some pickers filter on one and some on the other, and
 * a file saved without a .pdf suffix is still refused by validateUpload below.
 */
export const UPLOAD_ACCEPT = ['application/pdf', ...ALLOWED_EXTENSIONS].join(',')

/** Ceiling per file. Payroll attachments are receipts and scans, not media. */
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024

/** Human-readable size, for messages. */
const formatSize = (bytes: number): string =>
  bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(bytes % (1024 * 1024) === 0 ? 0 : 1)}MB`
    : `${Math.ceil(bytes / 1024)}KB`

/** Used in prompts and rejection messages. */
export const ALLOWED_LABEL = 'PDF'

export interface UploadRejection {
  /** Why the file was refused, ready to show to the user. */
  message: string
}

/**
 * Checks one file against the allowed types and the size ceiling.
 * Returns null when the file is acceptable.
 *
 * Matched on the extension, not file.type: the browser reports an empty type
 * for a file dragged from some sources, which would reject a legitimate PDF.
 * The suffix is the thing the user can actually see and correct.
 */
export const validateUpload = (file: File): UploadRejection | null => {
  const name = file.name.toLowerCase()
  const ext = name.slice(name.lastIndexOf('.'))

  if (!name.includes('.') || !ALLOWED_EXTENSIONS.includes(ext as typeof ALLOWED_EXTENSIONS[number])) {
    return {
      message: `“${file.name}” is not an accepted file type. Attach a ${ALLOWED_LABEL} file.`,
    }
  }

  if (file.size > MAX_UPLOAD_BYTES) {
    return {
      message: `“${file.name}” is ${formatSize(file.size)}. The limit is ${formatSize(MAX_UPLOAD_BYTES)}.`,
    }
  }

  return null
}
