import Modal from '../../components/Modal'
import DataState from '../../components/DataState'
import { formatAmount } from '../../components/reports'
import type { PayslipBreakdown, PayslipLine } from '../../types/employee'
import './PayslipModal.css'

interface PayslipModalProps {
  open: boolean
  onClose: () => void
  /** e.g. 'July 2026'. */
  periodLabel: string
  /** Employee id · name · date of joining, as the page already renders it. */
  employeeMeta: string
  breakdown: PayslipBreakdown | null
  loading: boolean
  error: string | null
}

/** An amount cell: formatted, or blank when the API sent no value. */
const amount = (n: number | null) => (n === null ? '' : formatAmount(n))

function LinesCard({
  title,
  lines,
  totalLabel,
  total,
}: {
  title: string
  lines: PayslipLine[]
  totalLabel: string
  total: number
}) {
  return (
    <section className="payslip-card">
      <header className="payslip-card-head">
        <h3 className="payslip-card-title">{title}</h3>
      </header>

      <table className="payslip-lines">
        <thead>
          <tr>
            <th>Component</th>
            <th className="payslip-num">Amount</th>
          </tr>
        </thead>
        <tbody>
          {lines.length === 0 ? (
            <tr>
              <td className="payslip-empty" colSpan={2}>
                None for this period.
              </td>
            </tr>
          ) : (
            lines.map((line) => (
              <tr key={line.order}>
                <td>{line.payCode}</td>
                <td className="payslip-num">{amount(line.amount)}</td>
              </tr>
            ))
          )}
        </tbody>
        <tfoot>
          <tr>
            <th>{totalLabel}</th>
            <th className="payslip-num">{formatAmount(total)}</th>
          </tr>
        </tfoot>
      </table>
    </section>
  )
}

export default function PayslipModal({
  open,
  onClose,
  periodLabel,
  employeeMeta,
  breakdown,
  loading,
  error,
}: PayslipModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Payslip · ${periodLabel}`}
      width={860}
    >
      {employeeMeta && <p className="payslip-meta">{employeeMeta}</p>}

      {/* No reveal delay here, unlike the page-level states: the modal opens on
          the click and its body would otherwise sit empty for a beat, reading
          as though the button did nothing. */}
      {loading && (
        <div className="payslip-loader" role="status" aria-live="polite" aria-busy="true">
          <span className="payslip-loader-spinner" aria-hidden="true" />
          <span className="payslip-loader-label">Loading payslip…</span>
        </div>
      )}

      {error && !loading && <DataState loading={false} error={error} compact />}

      {breakdown && !loading && !error && (
        <>
          {/* Earnings and deductions are two INDEPENDENT lists of different
              lengths, so each gets its own card rather than being padded into
              a single side-by-side table. */}
          <div className="payslip-cards">
            <LinesCard
              title="Earnings"
              lines={breakdown.earnings}
              totalLabel="Gross Earnings"
              total={breakdown.grossEarnings}
            />
            <LinesCard
              title="Deductions"
              lines={breakdown.deductions}
              totalLabel="Total Deductions"
              total={breakdown.totalDeductions}
            />
          </div>

          <section className="payslip-net">
            <span className="payslip-net-label">Net Pay</span>
            <span className="payslip-net-value">
              {formatAmount(breakdown.netPay)}
            </span>
          </section>
        </>
      )}
    </Modal>
  )
}
