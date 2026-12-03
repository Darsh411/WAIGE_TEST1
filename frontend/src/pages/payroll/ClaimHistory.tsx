import { useState } from 'react'
import {
  PageHead,
  ReportTable,
  ReportPagination,
  formatAmount,
  type Column,
} from '../../components/reports'
import ClaimRequestForm from './ClaimRequestForm'

interface ClaimRow {
  claimId: string | null
  claimedMonth: string
  status: 'APPROVE' | 'PENDING' | 'REJECTED' | null
  payComponents: string
  claimedAmount: number
  approvedAmount: number
  rejectionAmount: number
  unpaidAmount: number
  remarks: string
  isTotal?: boolean
}

const ROWS: ClaimRow[] = [
  {
    claimId: 'VAGPG3MEDVAGPG3001033026001',
    claimedMonth: 'March 2026',
    status: 'APPROVE',
    payComponents: 'MEDICAL ALLOWANCE',
    claimedAmount: 2000,
    approvedAmount: 2000,
    rejectionAmount: 0,
    unpaidAmount: 0,
    remarks: '',
  },
  {
    claimId: null,
    claimedMonth: 'Grand Total',
    status: null,
    payComponents: '',
    claimedAmount: 2000,
    approvedAmount: 2000,
    rejectionAmount: 0,
    unpaidAmount: 0,
    remarks: '',
    isTotal: true,
  },
]

const STATUS_PILL: Record<NonNullable<ClaimRow['status']>, string> = {
  APPROVE: 'rt-pill rt-pill-ok',
  PENDING: 'rt-pill rt-pill-warn',
  REJECTED: 'rt-pill rt-pill-err',
}

const columns: Column<ClaimRow>[] = [
  {
    key: 'claimId',
    label: 'Claim ID',
    width: '2fr',
    render: (r) =>
      r.claimId ? (
        <a className="rt-link" href="#">
          {r.claimId}
        </a>
      ) : (
        <strong>{r.claimedMonth}</strong>
      ),
  },
  {
    key: 'claimedMonth',
    label: 'Claimed Month',
    width: '1fr',
    render: (r) => (r.isTotal ? '' : r.claimedMonth),
  },
  {
    key: 'status',
    label: 'Status',
    width: '120px',
    render: (r) =>
      r.status ? (
        <span className={STATUS_PILL[r.status]}>{r.status}</span>
      ) : (
        ''
      ),
  },
  { key: 'payComponents', label: 'Pay Components', width: '1.4fr' },
  {
    key: 'claimedAmount',
    label: 'Claimed Amount',
    width: '140px',
    numeric: true,
    render: (r) => formatAmount(r.claimedAmount),
  },
  {
    key: 'approvedAmount',
    label: 'Approved Amount',
    width: '140px',
    numeric: true,
    render: (r) => formatAmount(r.approvedAmount),
  },
  {
    key: 'rejectionAmount',
    label: 'Rejection Amount',
    width: '140px',
    numeric: true,
    render: (r) => formatAmount(r.rejectionAmount),
  },
  {
    key: 'unpaidAmount',
    label: 'Unpaid Amount',
    width: '140px',
    numeric: true,
    render: (r) => formatAmount(r.unpaidAmount),
  },
  { key: 'remarks', label: 'Remarks', width: '1.4fr' },
]

export default function ClaimHistory() {
  const [view, setView] = useState<'list' | 'create'>('list')

  if (view === 'create') {
    return (
      <div className="report-page wide-page">
        <PageHead title="Claim Request" onBack={() => setView('list')} />
        <ClaimRequestForm
          onSave={() => setView('list')}
          onSubmit={() => setView('list')}
        />
      </div>
    )
  }

  return (
    <div className="report-page wide-page">
      <PageHead
        title="Claim History"
        actions={
          <button
            type="button"
            className="report-head-btn report-head-btn-add report-head-btn-label"
            onClick={() => setView('create')}
            aria-label="New claim request"
            title="New claim request"
          >
            + New Claim
          </button>
        }
      />
      <ReportTable<ClaimRow>
        columns={columns}
        rows={ROWS}
        rowMeta={(r) => (r.isTotal ? { emphasis: 'grand-total' } : undefined)}
        footer={<ReportPagination from={1} to={1} total={1} />}
      />
    </div>
  )
}
