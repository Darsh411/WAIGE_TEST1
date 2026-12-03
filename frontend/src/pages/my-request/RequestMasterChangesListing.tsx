import { useMemo } from 'react'
import { useApiResource } from '../../hooks/useApiResource'
import { employeeService } from '../../services/employee.service'
import AppIcon from '../../components/AppIcon'
import DataState from '../../components/DataState'
import PageLoader from '../../components/PageLoader'
import { PageHead, ReportTable, formatDate, type Column } from '../../components/reports'
import { pickString } from '../../utils/apiFields'
import type { RequestMasterChangeItem } from '../../types/employee'
import './RequestMasterChanges.css'

// GET /employees/request-master-changes — every master-change request this
// employee has raised. No query parameters; the JWT identifies the employee.
// The vendor marks the response shape "subject to change", so each field is
// read through a candidate list rather than a single exact key.

interface MasterChangeRow {
  requestedOn: string
  changeType: string
  effectiveFrom: string
  existingValue: string
  changeValue: string
  status: string
  attachment: string | null
}

/** Status → pill class. Anything unrecognised gets the neutral pill. */
const statusPill = (status: string): string => {
  const s = status.toLowerCase()
  if (s.startsWith('approve')) return 'rt-pill rt-pill-ok'
  if (s.startsWith('reject')) return 'rt-pill rt-pill-err'
  if (s.startsWith('pend')) return 'rt-pill rt-pill-warn'
  return 'rt-pill'
}

/** 'DD/MM/YYYY HH:mm:ss' → 'DD/MM/YYYY'; ISO dates go through formatDate. */
const prettyWhen = (value: string | null): string => {
  if (!value) return '—'
  const raw = value.trim()
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return formatDate(raw.slice(0, 10))
  return raw.split(' ')[0] || raw
}

const toRows = (rows: RequestMasterChangeItem[]): MasterChangeRow[] =>
  rows.map((row) => ({
    requestedOn: prettyWhen(pickString(row, ['requestedon', 'requested_on', 'reqdate'])),
    changeType: pickString(row, ['changetyp', 'change_type', 'changetype']) ?? '—',
    effectiveFrom: prettyWhen(
      pickString(row, ['effective_from', 'effectivefrom', 'efffrom'])
    ),
    existingValue:
      pickString(row, ['change_type_ex', 'existing_value', 'oldvalue']) ?? '—',
    changeValue: pickString(row, ['change_type_nw', 'new_value', 'newvalue']) ?? '—',
    status: pickString(row, ['status', 'reqstatus']) ?? '—',
    attachment: pickString(row, ['axp_attach', 'attachment', 'document']),
  }))

const columns: Column<MasterChangeRow>[] = [
  { key: 'requestedOn', label: 'Requested on', width: '140px' },
  { key: 'changeType', label: 'Employee Master Changes Type', width: '1.4fr' },
  { key: 'effectiveFrom', label: 'Effective From Date', width: '160px' },
  { key: 'existingValue', label: 'Existing Value', width: '1fr' },
  { key: 'changeValue', label: 'Change Value', width: '1fr' },
  {
    key: 'status',
    label: 'Status',
    width: '120px',
    render: (r) => <span className={statusPill(r.status)}>{r.status}</span>,
  },
  {
    key: 'attachment',
    label: 'Docs',
    width: '110px',
    align: 'center',
    // The API sends a file name, not a URL, so it is shown as a marker with the
    // name on hover — a link would have nowhere to go until a download
    // endpoint exists.
    render: (r) =>
      r.attachment ? (
        <span className="rt-doc" title={r.attachment}>
          <AppIcon name="paperclip" size={14} />
        </span>
      ) : (
        '—'
      ),
  },
]

export default function RequestMasterChangesListing() {
  const { data, loading, error, reload } = useApiResource<RequestMasterChangeItem[]>(
    () => employeeService.requestMasterChanges(),
    []
  )

  const rows = useMemo(() => toRows(data ?? []), [data])

  // One loading state for the whole screen: the spinner stands in for the
  // content instead of appearing beside it.
  if (loading) return <PageLoader />

  return (
    <div className="myreq-page wide-page">
      <PageHead title="Request Master Changes Listing" />

      <DataState
        loading={false}
        error={error}
        isEmpty={rows.length === 0}
        onRetry={reload}
        emptyText="No master change requests yet."
      />

      {!error && rows.length > 0 && (
        <ReportTable<MasterChangeRow> columns={columns} rows={rows} />
      )}
    </div>
  )
}
