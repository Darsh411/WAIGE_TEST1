import { useMemo, useState } from 'react'
import { useApiResource } from '../../hooks/useApiResource'
import { employeeService } from '../../services/employee.service'
import DataState from '../../components/DataState'
import PageLoader from '../../components/PageLoader'
import {
  PageHead,
  ReportTable,
  formatDate,
  type Column,
} from '../../components/reports'
import { pickString } from '../../utils/apiFields'
import type { ResignationItem } from '../../types/employee'
import ResignationForm, { type ResignationEmployee } from './ResignationForm'
import './ApplyResignation.css'

// GET /employees/resignation — the employee details this screen needs, plus
// which resignation actions are available. No query parameters; the JWT
// identifies the employee.
//
// `appres` / `vwres` / `wdres` arrive as HTML snippets (a Material icon span)
// rather than booleans. They are treated as availability flags — a non-empty
// value means the action is offered — and never rendered as markup.

interface ResignationRow extends ResignationEmployee {
  refNo: string
  withdrawalRef: string
  status: string
  canApply: boolean
  canView: boolean
  canWithdraw: boolean
}

const has = (value: string | null): boolean => Boolean(value && value.trim())

const toRows = (rows: ResignationItem[]): ResignationRow[] =>
  rows.map((row) => ({
    employeeCode: pickString(row, ['empid', 'employee_id']) ?? '—',
    employeeName: pickString(row, ['empname', 'employee_name', 'name']) ?? '—',
    dateOfJoin: pickString(row, ['doj', 'date_of_joining']) ?? '',
    department: pickString(row, ['department', 'dept']) ?? '—',
    designation: pickString(row, ['designation', 'desig']) ?? '—',
    refNo: pickString(row, ['refno', 'ref_no']) ?? '',
    withdrawalRef: pickString(row, ['withdrawal_ref', 'withdrawalref']) ?? '',
    status: pickString(row, ['estatus', 'status']) ?? '',
    canApply: has(pickString(row, ['appres'])),
    canView: has(pickString(row, ['vwres'])),
    canWithdraw: has(pickString(row, ['wdres'])),
  }))

export default function ApplyResignation() {
  const [active, setActive] = useState<ResignationRow | null>(null)

  const { data, loading, error, reload } = useApiResource<ResignationItem[]>(
    () => employeeService.resignation(),
    []
  )

  const rows = useMemo(() => toRows(data ?? []), [data])

  const columns: Column<ResignationRow>[] = [
    { key: 'employeeCode', label: 'Employee Id', width: '120px' },
    { key: 'employeeName', label: 'Employee Name', width: '150px' },
    {
      key: 'dateOfJoin',
      label: 'Date of Join',
      width: '120px',
      render: (r) => (r.dateOfJoin ? formatDate(r.dateOfJoin.slice(0, 10)) : '—'),
    },
    { key: 'department', label: 'Department', width: '140px' },
    { key: 'designation', label: 'Designation', width: '140px' },
    { key: 'refNo', label: 'Ref No', width: '110px', render: (r) => r.refNo || '—' },
    {
      key: 'withdrawalRef',
      label: 'Withdrawal Ref',
      width: '130px',
      render: (r) => r.withdrawalRef || '—',
    },
    { key: 'status', label: 'Status', width: '110px', render: (r) => r.status || '—' },
    {
      key: 'action',
      label: '',
      width: '70px',
      align: 'center',
      // The API decides whether applying is offered at all.
      render: (r) =>
        r.canApply ? (
          <button
            type="button"
            className="myreq-action"
            onClick={() => setActive(r)}
            aria-label={`Apply resignation for ${r.employeeName}`}
            title="Apply Resignation"
          >
            ↩
          </button>
        ) : (
          '—'
        ),
    },
  ]

  if (active) {
    return (
      <div className="myreq-page wide-page">
        <PageHead title="Resignation" onBack={() => setActive(null)} />
        <ResignationForm employee={active} onSubmit={() => setActive(null)} />
      </div>
    )
  }

  // One loading state for the whole screen: the spinner stands in for the
  // content instead of appearing beside it.
  if (loading) return <PageLoader />

  return (
    <div className="myreq-page wide-page">
      <PageHead title="Apply Resignation" />

      <DataState
        loading={false}
        error={error}
        isEmpty={rows.length === 0}
        onRetry={reload}
        emptyText="No resignation record found."
      />

      {!error && rows.length > 0 && (
        <ReportTable<ResignationRow> columns={columns} rows={rows} />
      )}
    </div>
  )
}
