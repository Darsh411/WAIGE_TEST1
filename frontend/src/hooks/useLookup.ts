import { useApiResource } from './useApiResource'
import { formsService } from '../services/forms.service'
import type { FormRow, LookupOption } from '../types/forms'

// Options for one field from POST /v1/lookup, refetched whenever the fields it
// depends on change.
//
//   const { options } = useLookup(
//     FORMS.shiftChange, 'shift_code', { shift_date: fromDate }, SHIFT_CODES
//   )
//
// `fallback` is what the select shows when the endpoint answers with nothing
// or cannot be reached. Every screen using this had a hardcoded list first, so
// keeping it means a lookup outage degrades to the previous behaviour instead
// of an empty dropdown nobody can submit through.

interface LookupState {
  options: LookupOption[]
  loading: boolean
  error: string | null
  /** True when `options` came from the API rather than the fallback. Callers
   *  use this before discarding a selection — only the server's list is
   *  authoritative enough to invalidate what someone already picked. */
  live: boolean
}

export function useLookup(
  form: string,
  field: string,
  depends: FormRow = {},
  fallback: LookupOption[] = []
): LookupState {
  /* Serialised so the effect compares by value: callers build `depends` inline,
   * so a new object arrives on every render and an identity check would loop. */
  const key = JSON.stringify(depends)

  /* Asking before the dependencies are filled in returns either everything or
   * an error, neither of which is the answer to "what fits this date". */
  const ready = Object.values(depends).every((v) => v !== '')

  const { data, loading, error } = useApiResource<LookupOption[]>(
    () => formsService.lookup(form, field, depends),
    [form, field, key],
    ready
  )

  const live = Boolean(data && data.length > 0)
  return { options: live ? data! : fallback, loading, error, live }
}
