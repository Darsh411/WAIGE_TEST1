import {
  PageHead,
  ReportTable,
  formatAmount,
  type Column,
} from '../../components/reports'
import DataState from '../../components/DataState'
import { useEmployee } from '../../context/employee-context'
import { useApiResource } from '../../hooks/useApiResource'
import { payrollService } from '../../services/payroll.service'
import type { ItComputationItem } from '../../types/payroll'
import PageLoader from '../../components/PageLoader'
import { currentPayPeriodLabel } from '../../utils/payslip'

/** Money column — right-aligned, tabular, formatted from the API's string amount. */
const amount = (
  key: keyof ItComputationItem,
  label: string,
  width = '170px'
): Column<ItComputationItem> => ({
  key,
  label,
  width,
  numeric: true,
  render: (r) => {
    const raw = r[key]
    if (raw == null || raw === '') return '—'
    const n = Number(raw)
    return Number.isNaN(n) ? String(raw) : formatAmount(n)
  },
})

/** Plain text column — falls back to an em dash when the API sends nothing. */
const text = (
  key: keyof ItComputationItem,
  label: string,
  width = '150px'
): Column<ItComputationItem> => ({
  key,
  label,
  width,
  render: (r) => {
    const v = r[key]
    return v == null || v === '' ? '—' : String(v)
  },
})

// The IT Computation endpoint (§7.1) returns the full computation sheet: the
// employee's payroll classification, then the statutory walk from gross income
// down to the tax due this month. Every field it sends is shown here, in that
// order, and the table scrolls horizontally to fit them.
const columns: Column<ItComputationItem>[] = [
  // Identity and payroll classification
  text('empid', 'Employee Id', '130px'),
  text('stype', 'Process Type', '140px'),
  text('empname', 'Employee Name', '180px'),
  text('panno', 'PAN', '140px'),
  text('aadharpanlink', 'PAN / Aadhar Link', '160px'),
  text('paycat', 'Pay Group', '120px'),
  text('costcenter', 'Cost Center', '160px'),
  text('payperiod', 'Pay Period', '140px'),

  // Income, exemptions and deductions
  amount('gross_total_income', 'Gross Salary'),
  amount('total_10_17_excemption', 'Exception u/s 10'),
  amount('standard_deduction', 'Standard Deduction', '180px'),
  amount('total_tax_on_employeement', 'Tax on Employment', '180px'),
  amount('total_housing_excemption', 'Income / Loss on House Property', '250px'),
  amount('total_vi_a_exemption', 'Chapter VI A Deduction', '200px'),
  amount('taxable_income', 'Taxable Income', '160px'),

  // Tax computation
  amount('tax_on_income', 'Tax on Income', '160px'),
  amount('section_87_relief', 'Section 87 Relief', '170px'),
  amount('tax_on_income_less_87_relief', 'Total Tax Payable', '180px'),
  amount('surcharge', 'Surcharge', '140px'),
  amount('education_cess', 'Education Cess', '160px'),
  amount('sur_marginal_relief_89', 'Rebate u/s 87', '160px'),
  amount('total_tax', 'Total Income Tax', '175px'),

  // Tax paid and balance
  amount('tax_paid', 'Tax Paid till Prev Month', '210px'),
  amount('month_tax', 'Current Month Tax', '185px'),
  amount('balance_tax', 'Balance Tax', '160px'),
]

export default function EmployeeITComputation() {
  // This sheet is for the current calendar month. The pay periods in Global
  // Variables are fixed server-side and lag behind it, so the period is derived
  // from today's date instead.
  const { employeeId, financialYear, loading: contextLoading } = useEmployee()
  const payPeriod = currentPayPeriodLabel()
  const ready = Boolean(employeeId && financialYear)

  const { data, loading, error, reload } = useApiResource<ItComputationItem[]>(
    () =>
      payrollService.itComputation({
        char_employeeid: employeeId as string,
        reqmonthyear_payperiod: payPeriod,
        reqyearyear_finanacialyearcode: financialYear as string,
      }),
    [employeeId, payPeriod, financialYear],
    ready
  )

  const rows = data ?? []

  // One loading state for the whole screen: the spinner stands in for the
  // content instead of appearing beside it.
  if (contextLoading || loading) return <PageLoader />

  return (
    <div className="report-page wide-page">
      <PageHead title="IT Computation" />

      <DataState
        loading={loading}
        error={error}
        isEmpty={ready && rows.length === 0}
        onRetry={reload}
        emptyText="No IT computation data found for this period."
      />

      {!loading && !error && rows.length > 0 && (
        <ReportTable<ItComputationItem>
          title="Employee details"
          columns={columns}
          rows={rows}
        />
      )}
    </div>
  )
}
