import { useMemo } from 'react'
import {
  PageHead,
  ReportTable,
  formatAmount,
  type Column,
} from '../../components/reports'
import DataState from '../../components/DataState'
import { useEmployee } from '../../context/employee-context'
import { useApiResource } from '../../hooks/useApiResource'
import { employeeService } from '../../services/employee.service'
import type { YtdReportItem } from '../../types/employee'
import PageLoader from '../../components/PageLoader'
import YTDTrendChart from './YTDTrendChart'

interface YTDRow {
  description: string
  total: number
  months: Record<string, number>
  emphasis?: 'accent'
  /** Add | Deduct | Reimburse | Subtotal — which side of the payslip. */
  addOrDeduct?: string
}

interface MonthCol {
  key: string
  label: string
}

const MONTH_NAMES = [
  'january', 'february', 'march', 'april', 'may', 'june',
  'july', 'august', 'september', 'october', 'november', 'december',
]

// Parse "January~2026" / "January 2026" -> sortable key + short label.
const parseMonth = (raw: string): MonthCol => {
  const [name = '', year = ''] = raw.split(/[~\s]+/)
  const idx = MONTH_NAMES.indexOf(name.toLowerCase())
  const key = idx >= 0 ? `${year}-${String(idx + 1).padStart(2, '0')}` : raw
  const label = idx >= 0 ? `${name.slice(0, 3)} ${year}` : raw
  return { key, label }
}

// Subtotal-style rows get accent emphasis.
const isAccent = (item: string) =>
  /(gross|total|net|cost to company)/i.test(item)

// Pivot flat {item, month, amount} rows into per-item rows with a month map.
const pivot = (items: YtdReportItem[]): { rows: YTDRow[]; months: MonthCol[] } => {
  const monthMap = new Map<string, MonthCol>()
  const rowMap = new Map<string, YTDRow>()

  for (const it of items) {
    const month = parseMonth(it.month)
    monthMap.set(month.key, month)

    const amount = Number(it.amount) || 0
    const existing = rowMap.get(it.item)
    if (existing) {
      existing.months[month.key] = (existing.months[month.key] ?? 0) + amount
      existing.total += amount
    } else {
      rowMap.set(it.item, {
        description: it.item,
        total: amount,
        months: { [month.key]: amount },
        emphasis: isAccent(it.item) ? 'accent' : undefined,
        addOrDeduct: it.addordeduct,
      })
    }
  }

  const months = [...monthMap.values()].sort((a, b) => a.key.localeCompare(b.key))
  return { rows: [...rowMap.values()], months }
}

export default function EmployeeYTDReport() {
  const { employeeId, companyCode, financialYear, loading: contextLoading } =
    useEmployee()
  const ready = Boolean(employeeId && companyCode && financialYear)

  const { data, loading, error, reload } = useApiResource<YtdReportItem[]>(
    () =>
      employeeService.ytdReport({
        char_employeeid: employeeId as string,
        char_companycode: companyCode as string,
        reqyearyear_finanacialyearcode: financialYear as string,
      }),
    [employeeId, companyCode, financialYear],
    ready
  )

  const { rows, months } = useMemo(() => pivot(data ?? []), [data])

  const columns = useMemo<Column<YTDRow>[]>(
    () => [
      {
        key: 'description',
        label: 'Pay Description',
        width: '260px',
        render: (row) =>
          row.emphasis === 'accent' ? (
            <strong>{row.description}</strong>
          ) : (
            row.description
          ),
      },
      {
        key: 'total',
        label: 'Total',
        width: '140px',
        numeric: true,
        render: (row) => formatAmount(row.total),
      },
      ...months.map(
        (m): Column<YTDRow> => ({
          key: m.key,
          label: m.label,
          width: '130px',
          numeric: true,
          render: (row) => formatAmount(row.months[m.key] ?? 0),
        })
      ),
    ],
    [months]
  )

  // One loading state for the whole screen: the spinner stands in for the
  // content instead of appearing beside it.
  if (contextLoading || loading) return <PageLoader />

  return (
    <div className="report-page wide-page">
      <PageHead title="YTD Report" />

      <DataState
        loading={loading}
        error={error}
        isEmpty={ready && rows.length === 0}
        onRetry={reload}
        emptyText="No YTD data found for this financial year."
      />

      {!loading && !error && rows.length > 0 && (
        <>
          <ReportTable<YTDRow>
            columns={columns}
            rows={rows}
            rowMeta={(row) =>
              row.emphasis ? { emphasis: row.emphasis } : undefined
            }
          />

          {/* Same pivoted data as the table, read along the month axis. The
              accent flag already marks the subtotal rows, so the chart reuses
              it rather than matching on the description a second time. Rows
              keep the API's payslip order, which is what sorts them into
              earnings and deductions when there is no add/deduct flag. */}
          <YTDTrendChart
            months={months}
            series={rows.map((row, i) => ({
              description: row.description,
              months: row.months,
              isSubtotal: row.emphasis === 'accent',
              addOrDeduct: row.addOrDeduct,
              order: i,
            }))}
          />
        </>
      )}
    </div>
  )
}
