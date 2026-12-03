import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { formatAxisAmount } from '../reports/format'
import { useThemeColors } from '../../hooks/useThemeColors'
import type { Artifact, ChartSpec, TableSpec } from '../../types/assistant'
import './ArtifactView.css'

const PALETTE = ['#2563eb', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4', '#64748b']

const color = (index: number, override?: string): string =>
  override ?? PALETTE[index % PALETTE.length]

/** Recharts' default tooltip is an unstyled white box with 10px padding — it
 *  ignores the theme and dwarfs the text inside it.
 *
 *  The surface tokens (--panel-2, --card-bg, --glass) are all translucent tints
 *  that only read as solid because an opaque page sits behind them. Floating
 *  over chart bars they show straight through, so the gradient is layered over
 *  an opaque --ink base rather than used on its own. */
const TOOLTIP_PROPS = {
  contentStyle: {
    background:
      'linear-gradient(160deg, rgba(255, 255, 255, 0.12), rgba(255, 255, 255, 0.04)), var(--ink)',
    border: '1px solid var(--faint)',
    borderRadius: 10,
    padding: '6px 9px',
    fontSize: 11,
    lineHeight: 1.4,
    maxWidth: 240,
    boxShadow: '0 6px 20px rgb(0 0 0 / 0.45)',
  },
  labelStyle: { color: 'var(--text)', fontSize: 10, marginBottom: 3, opacity: 0.7 },
  itemStyle: { padding: 0, fontSize: 11 },
  wrapperStyle: { outline: 'none' },
  // No move animation — the default glide makes the popup trail the cursor.
  isAnimationActive: false,
} as const

/** The default hovered-category highlight is an opaque-ish grey slab
 *  (rgba(204,204,204,0.2)) that washes out the bars underneath. */
const BAR_CURSOR = { fill: 'rgba(255, 255, 255, 0.05)' } as const

/** SVG presentation attributes can't resolve var(), so axis and grid colours
 *  are read from the theme (and re-read when it changes). */
const THEME_FALLBACKS = {
  '--muted': '#888da3',
  '--faint': 'rgba(255,255,255,0.08)',
}

/** Numeric ticks get the configured digit grouping (1,20,000); anything else
 *  the model sends on an axis passes through untouched. */
const axisTick = (v: unknown): string =>
  typeof v === 'number' ? formatAxisAmount(v) : String(v)

function ChartView({ spec }: { spec: ChartSpec }) {
  const theme = useThemeColors(THEME_FALLBACKS)
  const axis = { fontSize: 12, fill: theme['--muted'] } as const
  const grid = <CartesianGrid strokeDasharray="3 3" stroke={theme['--faint']} vertical={false} />
  const common = { data: spec.data, margin: { top: 8, right: 12, bottom: 4, left: 4 } }

  const chart = (() => {
    switch (spec.kind) {
      case 'bar':
        return (
          <BarChart {...common}>
            {grid}
            <XAxis dataKey={spec.xKey} tick={axis} tickFormatter={axisTick} />
            <YAxis tick={axis} width={72} tickFormatter={axisTick} />
            <Tooltip {...TOOLTIP_PROPS} cursor={BAR_CURSOR} />
            <Legend />
            {spec.series.map((s, i) => (
              <Bar key={s.key} dataKey={s.key} name={s.label} fill={color(i, s.color)} stackId={s.stackId} radius={[3, 3, 0, 0]} />
            ))}
          </BarChart>
        )
      case 'area':
        return (
          <AreaChart {...common}>
            {grid}
            <XAxis dataKey={spec.xKey} tick={axis} tickFormatter={axisTick} />
            <YAxis tick={axis} width={72} tickFormatter={axisTick} />
            <Tooltip {...TOOLTIP_PROPS} />
            <Legend />
            {spec.series.map((s, i) => (
              <Area key={s.key} dataKey={s.key} name={s.label} stroke={color(i, s.color)} fill={color(i, s.color)} fillOpacity={0.2} stackId={s.stackId} />
            ))}
          </AreaChart>
        )
      case 'pie': {
        const nameKey = spec.xKey
        const valueKey = spec.series[0]?.key ?? 'value'
        return (
          <PieChart>
            <Tooltip {...TOOLTIP_PROPS} />
            <Legend />
            <Pie data={spec.data} dataKey={valueKey} nameKey={nameKey} outerRadius="70%" label>
              {spec.data.map((_, i) => (
                <Cell key={i} fill={color(i)} />
              ))}
            </Pie>
          </PieChart>
        )
      }
      case 'line':
      default:
        return (
          <LineChart {...common}>
            {grid}
            <XAxis dataKey={spec.xKey} tick={axis} tickFormatter={axisTick} />
            <YAxis tick={axis} width={72} tickFormatter={axisTick} />
            <Tooltip {...TOOLTIP_PROPS} />
            <Legend />
            {spec.series.map((s, i) => (
              <Line key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={color(i, s.color)} strokeWidth={2} dot={false} />
            ))}
          </LineChart>
        )
    }
  })()

  return (
    <div className="artifact artifact-chart">
      <div className="artifact-title">{spec.title}</div>
      <div className="artifact-chart-area">
        <ResponsiveContainer width="100%" height={260}>
          {chart}
        </ResponsiveContainer>
      </div>
      {spec.note && <div className="artifact-note">{spec.note}</div>}
    </div>
  )
}

/** Human-format amounts (incl. scientific-notation strings like "1.5E+5") with
 *  Indian grouping; leave codes/dates/other text untouched. */
function formatCell(value: string | number): string {
  if (typeof value === 'number') return value.toLocaleString('en-IN', { maximumFractionDigits: 2 })
  const s = String(value ?? '').trim()
  // Group any purely-numeric string (plain, decimal, or scientific like "1.5E+5").
  // Skip 4-digit years so a bare "2026" doesn't become "2,026".
  if (/^-?\d+(\.\d+)?([eE][+-]?\d+)?$/.test(s)) {
    const n = Number(s)
    const isYear = /^\d{4}$/.test(s) && n >= 1900 && n <= 2100
    if (Number.isFinite(n) && !isYear) return n.toLocaleString('en-IN', { maximumFractionDigits: 2 })
  }
  return s
}

const NUMERIC_RE = /^-?\d+(\.\d+)?([eE][+-]?\d+)?$/

/** True for numbers and numeric strings (plain, decimal, or scientific). */
function isNumericValue(value: string | number): boolean {
  if (typeof value === 'number') return Number.isFinite(value)
  const s = String(value ?? '').trim()
  return s !== '' && NUMERIC_RE.test(s)
}

/** Resolve one alignment per column so the header lines up with its cells.
 *  Honours an explicit `align`; otherwise right-aligns purely numeric columns. */
function columnAlign(spec: TableSpec, c: TableSpec['columns'][number]): 'left' | 'right' | 'center' {
  if (c.align) return c.align
  const values = spec.rows.map((r) => r[c.key]).filter((v) => v !== '' && v != null)
  return values.length > 0 && values.every(isNumericValue) ? 'right' : 'left'
}

function TableView({ spec }: { spec: TableSpec }) {
  // Only emit <colgroup> when a column asks for a width; otherwise let the
  // auto layout size each column to its content and scroll horizontally.
  const hasExplicitWidths = spec.columns.some((c) => c.width != null)
  const aligns = spec.columns.map((c) => columnAlign(spec, c))
  return (
    <div className="artifact artifact-table">
      <div className="artifact-title">{spec.title}</div>
      <div className="artifact-table-scroll">
        <table>
          {hasExplicitWidths && (
            <colgroup>
              {spec.columns.map((c) => (
                <col key={c.key} style={c.width != null ? { width: `${c.width}px` } : undefined} />
              ))}
            </colgroup>
          )}
          <thead>
            <tr>
              {spec.columns.map((c, ci) => (
                <th key={c.key} style={{ textAlign: aligns[ci] }}>
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {spec.rows.map((row, i) => (
              <tr key={i}>
                {spec.columns.map((c, ci) => (
                  <td key={c.key} style={{ textAlign: aligns[ci] }}>
                    {formatCell(row[c.key])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export default function ArtifactView({ artifact }: { artifact: Artifact }) {
  return artifact.type === 'chart' ? (
    <ChartView spec={artifact} />
  ) : (
    <TableView spec={artifact} />
  )
}
