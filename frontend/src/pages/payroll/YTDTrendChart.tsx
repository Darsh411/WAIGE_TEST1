import { useMemo, useState } from 'react'
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { formatAmount } from '../../components/reports'
import { formatAxisAmount } from '../../components/reports/format'
import { useThemeColors } from '../../hooks/useThemeColors'
import {
  buildTrendGroups,
  type TrendGroup,
  type TrendGroupKey,
  type TrendMonth,
  type TrendSeries,
} from '../../utils/ytdTrend'
import './YTDTrendChart.css'

interface YTDTrendChartProps {
  series: TrendSeries[]
  months: TrendMonth[]
}

const FALLBACKS = {
  '--violet': '#a78bfa',
  '--mint': '#5eead4',
  '--amber': '#fbbf24',
  '--rose': '#fb7185',
  '--sky': '#38bdf8',
  '--lime': '#a3e635',
  '--pink': '#f472b6',
  '--orange': '#fb923c',
  '--muted': '#888da3',
  '--faint': 'rgba(255,255,255,0.08)',
}

type Token = keyof typeof FALLBACKS

/** Summary lines keep one colour each, so a line reads the same in the
 *  overview and when it reappears inside Net Pay's breakdown. */
const GROUP_TOKENS: Record<TrendGroupKey, Token> = {
  gross: '--mint',
  deductions: '--rose',
  net: '--violet',
}

/** Contributor lines, in the order they are ranked. Past eight the palette
 *  repeats — the popup still names every line. */
const CONTRIBUTOR_TOKENS: Token[] = [
  '--violet', '--mint', '--amber', '--rose', '--sky', '--lime', '--pink', '--orange',
]

/** One plotted line: a summary group in the overview, a contributor inside a
 *  group. */
interface PlotLine {
  key: string
  label: string
  color: string
  months: Record<string, number>
  /** Set on summary lines — the group whose breakdown the popup shows. */
  group?: TrendGroup
}

export default function YTDTrendChart({ series, months }: YTDTrendChartProps) {
  const colors = useThemeColors(FALLBACKS)
  const groups = useMemo(() => buildTrendGroups(series, months), [series, months])

  /* The group opened from the legend (its contributors are drawn instead of
     the three summary lines), and the line under the cursor. */
  const [focus, setFocus] = useState<TrendGroupKey | null>(null)
  const [hovered, setHovered] = useState<string | null>(null)
  const focused = groups.find((g) => g.key === focus) ?? null

  const lines = useMemo<PlotLine[]>(() => {
    if (!focused) {
      return groups.map((g) => ({
        key: g.key,
        label: g.label,
        color: colors[GROUP_TOKENS[g.key]],
        months: g.months,
        group: g,
      }))
    }
    return focused.contributors.map((c, i) => {
      // Net Pay's contributors are the other two groups — keep their colours.
      const asGroup = groups.find((g) => g.label === c.description)
      const token = asGroup
        ? GROUP_TOKENS[asGroup.key]
        : CONTRIBUTOR_TOKENS[i % CONTRIBUTOR_TOKENS.length]
      return { key: c.description, label: c.description, color: colors[token], months: c.months }
    })
  }, [focused, groups, colors])

  /* One point per month, each carrying every line as its own key — the row
     shape recharts expects for a multi-line chart. */
  const data = useMemo(
    () =>
      months.map((m) => {
        const point: Record<string, string | number> = { month: m.label, monthKey: m.key }
        for (const l of lines) point[l.key] = l.months[m.key] ?? 0
        return point
      }),
    [months, lines]
  )

  const openGroup = (key: TrendGroupKey | null) => {
    setFocus(key)
    setHovered(null)
  }

  // A single month gives a line no direction to travel — nothing to trend yet.
  const hasData = groups.some((g) => g.contributors.length > 0)
  if (!hasData || months.length < 2) return null

  return (
    <section className="ytd-trend">
      <header className="ytd-trend-head">
        <h3 className="ytd-trend-title">
          {focused ? `${focused.label} breakdown` : 'Salary trend'}
        </h3>
        {focused && (
          <button type="button" className="ytd-trend-back" onClick={() => openGroup(null)}>
            ← All components
          </button>
        )}
      </header>

      <div className="ytd-trend-chart">
        <ResponsiveContainer width="100%" height={340}>
          <LineChart data={data} margin={{ top: 8, right: 16, bottom: 4, left: 8 }}>
            <CartesianGrid
              strokeDasharray="3 3"
              stroke={colors['--faint']}
              vertical={false}
            />
            <XAxis
              dataKey="month"
              tick={{ fill: colors['--muted'], fontSize: 11 }}
              axisLine={{ stroke: colors['--faint'] }}
              tickLine={false}
            />
            <YAxis
              tick={{ fill: colors['--muted'], fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              width={84}
              tickFormatter={formatAxisAmount}
            />
            {/* No move animation: the default 400ms glide makes the popup trail
                behind the cursor. */}
            <Tooltip
              isAnimationActive={false}
              content={<TrendTooltip lines={lines} hovered={hovered} />}
            />
            {lines.map((l) => (
              <Line
                key={l.key}
                type="monotone"
                dataKey={l.key}
                name={l.label}
                stroke={l.color}
                strokeWidth={hovered === l.key ? 3 : 2}
                strokeOpacity={hovered && hovered !== l.key ? 0.35 : 1}
                dot={{ r: 2.5, strokeWidth: 0, fill: l.color }}
                activeDot={{ r: 5 }}
              />
            ))}
            {/* A 2px stroke is too thin to hover reliably, so each line gets a
                wide transparent twin on top that owns the hover. Kept out of the
                popup and the legend. */}
            {lines.map((l) => (
              <Line
                key={`${l.key}-hit`}
                type="monotone"
                dataKey={l.key}
                stroke="transparent"
                strokeWidth={16}
                dot={false}
                activeDot={false}
                legendType="none"
                tooltipType="none"
                isAnimationActive={false}
                onMouseEnter={() => setHovered(l.key)}
                onMouseLeave={() => setHovered(null)}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>

      {/* Our own legend rather than recharts': in the overview each entry is a
          button that opens that component's breakdown. */}
      <ul className="ytd-trend-legend">
        {lines.map((l) => (
          <li key={l.key}>
            {l.group ? (
              <button
                type="button"
                className="ytd-trend-legend-item ytd-trend-legend-btn"
                onClick={() => openGroup(l.group!.key)}
                onMouseEnter={() => setHovered(l.key)}
                onMouseLeave={() => setHovered(null)}
                title={`Show what makes up ${l.label}`}
              >
                <span className="ytd-trend-legend-dot" style={{ background: l.color }} />
                {l.label}
              </button>
            ) : (
              <span className="ytd-trend-legend-item">
                <span className="ytd-trend-legend-dot" style={{ background: l.color }} />
                {l.label}
              </span>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}

interface TooltipEntry {
  dataKey?: string | number
  value?: number
  payload?: { monthKey?: string }
}

/** Popup for one month.
 *
 *  Over a summary line it shows that line's breakdown for the month — every
 *  contributor and the total they sum to. Anywhere else it lists each plotted
 *  line's value, largest first. */
function TrendTooltip({
  active,
  payload,
  label,
  lines,
  hovered,
}: {
  active?: boolean
  payload?: TooltipEntry[]
  label?: string
  lines: PlotLine[]
  hovered: string | null
}) {
  if (!active || !payload?.length) return null
  const monthKey = payload[0].payload?.monthKey ?? ''
  const hoveredLine = lines.find((l) => l.key === hovered)
  const group = hoveredLine?.group

  if (group) {
    const isNet = group.key === 'net'
    const parts = group.contributors
      .map((c) => ({ label: c.description, value: c.months[monthKey] ?? 0 }))
      .filter((p) => p.value !== 0)
    return (
      <div className="ytd-trend-tooltip">
        <div className="ytd-trend-tooltip-label">
          <span style={{ color: hoveredLine.color }}>{group.label}</span> · {label}
        </div>
        {parts.map((p, i) => (
          <div key={p.label} className="ytd-trend-tooltip-row">
            <span>{p.label}</span>
            <span className="ytd-trend-tooltip-value">
              {/* Net = Gross − Deductions: show the subtraction. */}
              {isNet && i > 0 ? '− ' : ''}
              {formatAmount(p.value)}
            </span>
          </div>
        ))}
        <div className="ytd-trend-tooltip-row ytd-trend-tooltip-total">
          <span>Total</span>
          <span className="ytd-trend-tooltip-value">
            {formatAmount(group.months[monthKey] ?? 0)}
          </span>
        </div>
      </div>
    )
  }

  const rows = lines
    .map((l) => ({ line: l, value: l.months[monthKey] ?? 0 }))
    .sort((a, b) => b.value - a.value)
  const hasGroups = lines.some((l) => l.group)
  return (
    <div className="ytd-trend-tooltip">
      <div className="ytd-trend-tooltip-label">{label}</div>
      {rows.map(({ line, value }) => (
        <div
          key={line.key}
          className={`ytd-trend-tooltip-row${hovered === line.key ? ' is-hovered' : ''}`}
        >
          <span style={{ color: line.color }}>{line.label}</span>
          <span className="ytd-trend-tooltip-value">{formatAmount(value)}</span>
        </div>
      ))}
      {hasGroups && (
        <div className="ytd-trend-tooltip-hint">Hover a line for its breakdown</div>
      )}
    </div>
  )
}
