import { useMemo } from 'react'
import {
  PageHead,
  ReportTable,
  formatAmount,
  formatDate,
  type Column,
} from '../../components/reports'
import DataState from '../../components/DataState'
import { useApiResource } from '../../hooks/useApiResource'
import { useEmployee } from '../../context/employee-context'
import { payrollService } from '../../services/payroll.service'
import { parseCtcBreakup, type CtcElement } from '../../utils/ctcBreakup'
import type { FlexBreakupItem } from '../../types/payroll'

interface CTCDetailsRow {
  sno: number
  effectiveDate: string | null
  currentAnnualCTC: number | null
  monthlyFixedCompensation: number | null
  proratedCTC: number | null
}

interface SalaryRow {
  sno: number | null
  payElement: string
  payComponents: string
  effectiveDate: string | null
  amountPerMonth: number | null
  totalPayable: number | null
  lop: number | null
  paidTillDate: number | null
  balancePayable: number | null
  isTotal?: boolean
}

interface ReconRow {
  totalPayable: number | null
  lop: number | null
  paidTillDate: number | null
  balancePayable: number | null
}

/* A field the API did not send renders as a dash, never 0 — on a salary
 * breakup a fabricated zero reads as a real figure. */
const amount = (n: number | null) => (n === null ? '—' : formatAmount(n))

const toRow = (e: CtcElement, i: number): SalaryRow => ({
  sno: i + 1,
  payElement: e.natureOfPay,
  payComponents: e.description,
  effectiveDate: e.effectiveDate,
  amountPerMonth: e.monthAmount,
  totalPayable: e.totalPayable,
  lop: e.lop,
  paidTillDate: e.paidTillDate,
  balancePayable: e.balancePayable,
})

const sum = (rows: SalaryRow[], key: keyof SalaryRow): number =>
  rows.reduce((s, r) => s + ((r[key] as number | null) ?? 0), 0)

const withTotal = (rows: SalaryRow[]): SalaryRow[] =>
  rows.length === 0
    ? rows
    : [
        ...rows,
        {
          sno: null,
          payElement: '',
          payComponents: 'Total:',
          effectiveDate: null,
          amountPerMonth: sum(rows, 'amountPerMonth'),
          totalPayable: sum(rows, 'totalPayable'),
          lop: sum(rows, 'lop'),
          paidTillDate: sum(rows, 'paidTillDate'),
          balancePayable: sum(rows, 'balancePayable'),
          isTotal: true,
        },
      ]

const ctcDetailsCols: Column<CTCDetailsRow>[] = [
  { key: 'sno', label: 'S.no', width: '70px', align: 'center' },
  { key: 'effectiveDate', label: 'Effective Date', render: (r) => (r.effectiveDate ? formatDate(r.effectiveDate.slice(0, 10)) : '—') },
  { key: 'currentAnnualCTC', label: 'Current Annual CTC', numeric: true, render: (r) => amount(r.currentAnnualCTC) },
  { key: 'monthlyFixedCompensation', label: 'Monthly Fixed Compensation', numeric: true, render: (r) => amount(r.monthlyFixedCompensation) },
  { key: 'proratedCTC', label: 'Prorated CTC', numeric: true, render: (r) => amount(r.proratedCTC) },
]

const nameCols: Column<SalaryRow>[] = [
  { key: 'sno', label: 'S.no', width: '70px', align: 'center', render: (r) => (r.isTotal ? '' : r.sno) },
  { key: 'payElement', label: 'Pay Element', width: '1fr' },
  {
    key: 'payComponents',
    label: 'Pay Components',
    width: '1.5fr',
    render: (r) => (r.isTotal ? <strong>{r.payComponents}</strong> : r.payComponents),
  },
  { key: 'effectiveDate', label: 'Effective Date', width: '120px', render: (r) => (r.effectiveDate ? formatDate(r.effectiveDate.slice(0, 10)) : '') },
  { key: 'amountPerMonth', label: 'Amount Per Month', width: '130px', numeric: true, render: (r) => amount(r.amountPerMonth) },
  { key: 'totalPayable', label: 'Total Payable', width: '120px', numeric: true, render: (r) => amount(r.totalPayable) },
]

/* The fixed section carries no LOP, paid-till-date or balance — the API only
 * breaks those down for the flexi rows — so those columns are shown on the
 * flexi table alone rather than as four columns of dashes. */
const flexiCols: Column<SalaryRow>[] = [
  ...nameCols,
  { key: 'lop', label: 'LOP', width: '70px', numeric: true, render: (r) => amount(r.lop) },
  { key: 'paidTillDate', label: 'Paid Till Date', width: '120px', numeric: true, render: (r) => amount(r.paidTillDate) },
  { key: 'balancePayable', label: 'Balance Payable', width: '130px', numeric: true, render: (r) => amount(r.balancePayable) },
]

const reconCols: Column<ReconRow>[] = [
  { key: 'totalPayable', label: 'Total Payable', width: '25%', numeric: true, align: 'center', render: (r) => amount(r.totalPayable) },
  { key: 'lop', label: 'LOP', width: '25%', numeric: true, align: 'center', render: (r) => amount(r.lop) },
  { key: 'paidTillDate', label: 'Paid Till Date', width: '25%', numeric: true, align: 'center', render: (r) => amount(r.paidTillDate) },
  { key: 'balancePayable', label: 'Balance Payable', width: '25%', numeric: true, align: 'center', render: (r) => amount(r.balancePayable) },
]

export default function FlexiBreakup() {
  const { companyCode, companyId, branchId, financialYear, payPeriod, employeeMainId } =
    useEmployee()

  const ready =
    Boolean(companyCode) &&
    companyId !== null &&
    branchId !== null &&
    employeeMainId !== null &&
    Boolean(financialYear) &&
    Boolean(payPeriod)

  const { data, loading, error, reload } = useApiResource<FlexBreakupItem[]>(
    () =>
      payrollService.flexBreakup({
        char_companycode: companyCode as string,
        num_companyid: companyId as number,
        num_branchid: branchId as number,
        financial_year: financialYear as string,
        reqmonthyear_payperiod: payPeriod as string,
        num_employeemainid: employeeMainId as number,
      }),
    [companyCode, companyId, branchId, financialYear, payPeriod, employeeMainId],
    ready
  )

  // Single record wrapping a JSON column of named sections — see ctcBreakup.ts.
  const breakup = useMemo(() => parseCtcBreakup(data ?? []), [data])

  const ctcDetails = useMemo<CTCDetailsRow[]>(
    () =>
      breakup?.summary
        ? [
            {
              sno: 1,
              effectiveDate: breakup.summary.effectiveDate,
              currentAnnualCTC: breakup.summary.annualCtc,
              monthlyFixedCompensation: breakup.summary.monthlyAmount,
              proratedCTC: breakup.summary.proratedCtc,
            },
          ]
        : [],
    [breakup]
  )

  // The API already splits these two lists; no guessing from the element name.
  const fixed = useMemo(() => withTotal((breakup?.fixed ?? []).map(toRow)), [breakup])
  const flexi = useMemo(() => withTotal((breakup?.flexi ?? []).map(toRow)), [breakup])

  /* Reconciliation and rounding come from the API, not from summing the rows —
   * the totals cover figures (such as paid-till-date on fixed pay) that are
   * never broken out per row, so a local sum would disagree with payroll. */
  const recon = useMemo<ReconRow[]>(
    () => (breakup?.recon ? [breakup.recon] : []),
    [breakup]
  )
  const rounding = useMemo<ReconRow[]>(
    () => (breakup?.rounding ? [breakup.rounding] : []),
    [breakup]
  )

  const nothing = !breakup

  return (
    <div className="report-page wide-page">
      <PageHead title="Flexi Breakup" />

      {!ready && !loading ? (
        <DataState
          loading={false}
          error="Waiting on the employee session — company code, company id, branch, financial year and pay period are all required by this report."
        />
      ) : null}

      {ready && (loading || error || nothing) ? (
        <DataState
          loading={loading}
          error={error}
          isEmpty={nothing}
          onRetry={reload}
          loadingText="Loading flexi breakup…"
          emptyText="No breakup records for this pay period."
        />
      ) : null}

      {ctcDetails.length > 0 && (
        <ReportTable<CTCDetailsRow>
          title="CTC Details"
          columns={ctcDetailsCols}
          rows={ctcDetails}
        />
      )}

      {fixed.length > 0 && (
        <ReportTable<SalaryRow>
          title="Fixed Salary and Retirals — Defined by Company"
          columns={nameCols}
          rows={fixed}
          rowMeta={(r) => (r.isTotal ? { emphasis: 'total' } : undefined)}
        />
      )}

      {flexi.length > 0 && (
        <ReportTable<SalaryRow>
          title="Flexi Plan — Allocation by Employee"
          columns={flexiCols}
          rows={flexi}
          rowMeta={(r) => (r.isTotal ? { emphasis: 'total' } : undefined)}
        />
      )}

      {recon.length > 0 && (
        <ReportTable<ReconRow>
          title="Total CTC Reconciliation"
          columns={reconCols}
          rows={recon}
        />
      )}

      {rounding.length > 0 && (
        <ReportTable<ReconRow>
          title="Rounding off Difference"
          columns={reconCols}
          rows={rounding}
        />
      )}
    </div>
  )
}
