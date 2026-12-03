import { useMemo, useState } from 'react'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
  Legend,
} from 'recharts'
import SalaryCard from '../components/SalaryCard'
import GlassCard from '../components/GlassCard'
import DataState from '../components/DataState'
import { formatAxisAmount } from '../components/reports/format'
import { useApiResource } from '../hooks/useApiResource'
import { useThemeColors } from '../hooks/useThemeColors'
import { useEmployee } from '../context/employee-context'
import { payrollService } from '../services/payroll.service'
import { chartSeries, parsePayPeriods } from '../utils/payAnalytics'
import type { AnalyticsPayInfoItem } from '../types/payroll'
import './Analytics.css'


const LEAVE_DATA = [
  { name: 'Casual Leave (CL)', total: 12, used: 3, balance: 9 },
  { name: 'Sick Leave (SL)', total: 8, used: 2, balance: 6 },
  { name: 'Earned Leave (EL)', total: 18, used: 5, balance: 13 },
]

/** Recharts paints to SVG attributes, so theme tokens are resolved to colours;
 *  useThemeColors re-reads them whenever the theme changes. */
const THEME_FALLBACKS = {
  '--violet': '#a78bfa',
  '--mint': '#5eead4',
  '--rose': '#fb7185',
  '--amber': '#fbbf24',
  '--muted': '#888da3',
  '--faint': 'rgba(255,255,255,0.08)',
}

const TYPE_COLORS: Record<string, string> = {
  earning: '--violet',
  deduction: '--rose',
  total: '--mint',
  employer: '--amber',
}

interface ChartTooltipPayload {
  color?: string
  name?: string
  value?: number
}

interface ChartTooltipProps {
  active?: boolean
  payload?: ChartTooltipPayload[]
  label?: string
}

function PaycodeTooltip({ active, payload, label }: ChartTooltipProps) {
  if (!active || !payload?.length) return null
  return (
    <div className="chart-tooltip">
      <div className="tooltip-label">{label}</div>
      {payload.map((entry: ChartTooltipPayload, i: number) => (
        <div key={i} className="tooltip-row">
          <span style={{ color: entry.color }}>{entry.name}</span>
          <span>
            {'₹'}
            {Number(entry.value).toLocaleString('en-IN')}
          </span>
        </div>
      ))}
    </div>
  )
}

function LeaveTooltip({ active, payload, label }: ChartTooltipProps) {
  if (!active || !payload?.length) return null
  return (
    <div className="chart-tooltip">
      <div className="tooltip-label">{label}</div>
      {payload.map((entry: ChartTooltipPayload, i: number) => (
        <div key={i} className="tooltip-row">
          <span style={{ color: entry.color }}>{entry.name}</span>
          <span>{entry.value} days</span>
        </div>
      ))}
    </div>
  )
}

export default function Analytics() {
  /* Paycode figures come from the analytics endpoint. It needs only the company
   * code and EMPMAID, both of which the session already holds. */
  const { companyCode, employeeMainId } = useEmployee()
  const analyticsReady = Boolean(companyCode) && employeeMainId !== null

  const {
    data: payInfo,
    loading: payInfoLoading,
    error: payInfoError,
    reload: reloadPayInfo,
  } = useApiResource<AnalyticsPayInfoItem[]>(
    () =>
      payrollService.analyticsPayInfo({
        char_companycode: companyCode as string,
        num_employeemainid: employeeMainId as number,
      }),
    [companyCode, employeeMainId],
    analyticsReady
  )

  /* The endpoint returns several pay periods at once, newest first after
   * parsing. The chart shows one; the three cards show the most recent three. */
  const periods = useMemo(() => parsePayPeriods(payInfo ?? []), [payInfo])
  const [periodLabel, setPeriodLabel] = useState<string | null>(null)
  const period =
    periods.find((p) => p.label === periodLabel) ?? periods[0] ?? null
  const paycodes = useMemo(() => chartSeries(period), [period])

  /* Cards read newest → oldest. Only the periods the API actually returned are
   * rendered, so a first month in the system shows one card rather than three
   * with invented months. */
  const CARD_TITLES = ['This Month', 'Last Month', '2 Months Ago']
  const days = (n: number | null) => (n === null ? '—' : n.toFixed(2))

  const theme = useThemeColors(THEME_FALLBACKS)
  const colors = {
    violet: theme['--violet'],
    mint: theme['--mint'],
    rose: theme['--rose'],
    amber: theme['--amber'],
    muted: theme['--muted'],
    faint: theme['--faint'],
  }

  const barColor = (type: string) =>
    theme[(TYPE_COLORS[type] ?? '--muted') as keyof typeof THEME_FALLBACKS]

  return (
    <div className="analytics">
      <div className="view-head">
        <h1 className="view-title">Analytics</h1>
        {/* The sentence and the period picker were two stacked blocks saying
            the same thing. The dropdown now sits inline as the period itself,
            so the line reads as one statement. */}
        <p className="view-sub analytics-sub">
          <span>Payroll snapshot and leave summary for</span>
          {periods.length > 1 ? (
            <select
              id="analytics-period"
              className="analytics-period-select"
              value={period?.label ?? ''}
              onChange={(e) => setPeriodLabel(e.target.value)}
              aria-label="Pay period"
            >
              {periods.map((p) => (
                <option key={p.label} value={p.label}>
                  {p.label}
                </option>
              ))}
            </select>
          ) : (
            <span>{period ? `${period.label}.` : 'the current period.'}</span>
          )}
        </p>
      </div>

      <section className="salary-cards-row">
        {periods.slice(0, 3).map((p, i) => (
          <SalaryCard
            key={p.label}
            title={CARD_TITLES[i]}
            month={p.label}
            lopLopr={p.lop === null ? '—' : p.lop.toFixed(2)}
            /* The endpoint reports no arrear-days figure. Arrear paycodes carry
               amounts, not days, so this stays a dash rather than a made-up 0. */
            arrearDays="—"
            payableDays={days(p.workingDays)}
          />
        ))}
      </section>

      <section className="charts-row">
        <GlassCard label="Paycode-wise Current Month Summary">
          {!analyticsReady || payInfoLoading || payInfoError || paycodes.length === 0 ? (
            <DataState
              loading={payInfoLoading}
              error={
                analyticsReady
                  ? payInfoError
                  : 'Waiting on the employee session — company code and employee id are required.'
              }
              isEmpty={paycodes.length === 0}
              onRetry={reloadPayInfo}
              loadingText="Loading pay analytics…"
              emptyText="No pay information for this employee."
              compact
            />
          ) : (
          <div className="chart-wrap">
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={paycodes}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke={colors.faint}
                  vertical={false}
                />
                <XAxis
                  dataKey="name"
                  tick={{ fill: colors.muted, fontSize: 10 }}
                  axisLine={{ stroke: colors.faint }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: colors.muted, fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                  width={80}
                  tickFormatter={formatAxisAmount}
                />
                {/* No move animation — the default glide trails the cursor. */}
                <Tooltip
                  content={<PaycodeTooltip />}
                  cursor={false}
                  isAnimationActive={false}
                />
                <Bar dataKey="amount" radius={[4, 4, 0, 0]} name="Amount">
                  {paycodes.map((entry, i) => (
                    <Cell key={i} fill={barColor(entry.type)} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
            <div className="chart-legend">
              <span className="legend-item">
                <span
                  className="legend-dot"
                  style={{ background: colors.violet }}
                />
                Earnings
              </span>
              <span className="legend-item">
                <span
                  className="legend-dot"
                  style={{ background: colors.rose }}
                />
                Deductions
              </span>
              <span className="legend-item">
                <span
                  className="legend-dot"
                  style={{ background: colors.mint }}
                />
                Pay Summary
              </span>
              <span className="legend-item">
                <span
                  className="legend-dot"
                  style={{ background: colors.amber }}
                />
                Employer Contributions
              </span>
            </div>
          </div>
          )}
        </GlassCard>

        <GlassCard label="Leave Summary" tag="FY 2026-27">
          <div className="chart-wrap">
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={LEAVE_DATA} barGap={4}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke={colors.faint}
                  vertical={false}
                />
                <XAxis
                  dataKey="name"
                  tick={{ fill: colors.muted, fontSize: 10 }}
                  axisLine={{ stroke: colors.faint }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: colors.muted, fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={formatAxisAmount}
                />
                <Tooltip
                  content={<LeaveTooltip />}
                  cursor={false}
                  isAnimationActive={false}
                />
                <Legend
                  wrapperStyle={{ fontSize: 11, color: colors.muted }}
                  iconType="circle"
                  iconSize={8}
                />
                <Bar
                  dataKey="total"
                  fill={colors.violet}
                  radius={[4, 4, 0, 0]}
                  name="Total"
                />
                <Bar
                  dataKey="used"
                  fill={colors.rose}
                  radius={[4, 4, 0, 0]}
                  name="Used"
                />
                <Bar
                  dataKey="balance"
                  fill={colors.mint}
                  radius={[4, 4, 0, 0]}
                  name="Balance"
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </GlassCard>
      </section>
    </div>
  )
}
