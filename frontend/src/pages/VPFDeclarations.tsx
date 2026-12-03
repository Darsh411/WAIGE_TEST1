import { useState } from 'react'
import PageHeader from '../components/PageHeader'
import './VPFDeclarations.css'

interface VPFEntry {
  id: string
  month: string
  vpfSalary: number
  vpfPct: number
  calculatedAmount: number
}

const INITIAL_ENTRIES: VPFEntry[] = [
  { id: '1', month: 'June 2026', vpfSalary: 60000, vpfPct: 10, calculatedAmount: 6000 },
  { id: '2', month: 'March 2026', vpfSalary: 60000, vpfPct: 10, calculatedAmount: 6000 },
]

const MONTHS = [
  'January 2026', 'February 2026', 'March 2026', 'April 2026',
  'May 2026', 'June 2026', 'July 2026', 'August 2026',
  'September 2026', 'October 2026', 'November 2026', 'December 2026',
]

const fmt = (n: number) => n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export default function VPFDeclarations() {
  const [entries, setEntries] = useState(INITIAL_ENTRIES)
  const [activeId, setActiveId] = useState<string | null>(null)
  const [isNew, setIsNew] = useState(false)

  const [form, setForm] = useState({
    month: '',
    vpfSalary: 60000,
    declarationType: 'PERCENTAGE',
    vpfAmount: 0,
    vpfPct: 10,
  })

  const calculatedAmount =
    form.declarationType === 'PERCENTAGE'
      ? (form.vpfSalary * form.vpfPct) / 100
      : form.vpfAmount

  const totalVpf = entries.reduce((s, e) => s + e.calculatedAmount, 0)

  const openEdit = (entry: VPFEntry) => {
    setIsNew(false)
    setActiveId(entry.id)
    setForm({
      month: entry.month,
      vpfSalary: entry.vpfSalary,
      declarationType: 'PERCENTAGE',
      vpfAmount: entry.calculatedAmount,
      vpfPct: entry.vpfPct,
    })
  }

  const openNew = () => {
    setActiveId(null)
    setIsNew(true)
    setForm({ month: '', vpfSalary: 60000, declarationType: 'PERCENTAGE', vpfAmount: 0, vpfPct: 10 })
  }

  const close = () => {
    setActiveId(null)
    setIsNew(false)
  }

  const handleSubmit = () => {
    if (activeId) {
      setEntries((prev) =>
        prev.map((e) => e.id === activeId ? { ...e, vpfSalary: form.vpfSalary, vpfPct: form.vpfPct, calculatedAmount } : e)
      )
    } else if (isNew && form.month) {
      setEntries((prev) => [
        { id: String(Date.now()), month: form.month, vpfSalary: form.vpfSalary, vpfPct: form.vpfPct, calculatedAmount },
        ...prev,
      ])
    }
    close()
  }

  const removeEntry = (id: string) => {
    setEntries((prev) => prev.filter((e) => e.id !== id))
    close()
  }

  const renderForm = () => (
    <div className="dc-form">
      <div className="dc-form-strip">
        <div className="dc-strip-cell">
          <span className="dc-strip-label">Employee</span>
          <span className="dc-strip-val">VAGPG3001 — Mahesh</span>
        </div>
        <div className="dc-strip-cell">
          <span className="dc-strip-label">VPF Salary</span>
          <span className="dc-strip-val">₹{fmt(form.vpfSalary)}</span>
        </div>
      </div>
      <div className="dc-form-grid">
        <div className="dc-field">
          <label className="field-label">Salary Month</label>
          {activeId ? (
            <div className="readonly-field">{form.month}</div>
          ) : (
            <select className="form-control" value={form.month} onChange={(e) => setForm((f) => ({ ...f, month: e.target.value }))}>
              <option value="">Select month</option>
              {MONTHS.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          )}
        </div>
        <div className="dc-field">
          <label className="field-label">Declaration Type</label>
          <select className="form-control" value={form.declarationType} onChange={(e) => setForm((f) => ({ ...f, declarationType: e.target.value }))}>
            <option value="PERCENTAGE">Percentage</option>
            <option value="AMOUNT">Fixed Amount</option>
          </select>
        </div>
        {form.declarationType === 'AMOUNT' ? (
          <div className="dc-field">
            <label className="field-label">VPF Amount</label>
            <input type="number" className="form-control" value={form.vpfAmount} onChange={(e) => setForm((f) => ({ ...f, vpfAmount: parseFloat(e.target.value) || 0 }))} />
          </div>
        ) : (
          <div className="dc-field">
            <label className="field-label">VPF Percentage (%)</label>
            <input type="number" className="form-control" value={form.vpfPct} onChange={(e) => setForm((f) => ({ ...f, vpfPct: parseFloat(e.target.value) || 0 }))} />
          </div>
        )}
        <div className="dc-field dc-field--result">
          <span className="dc-result-label">Calculated</span>
          <span className="dc-result-value">₹{fmt(calculatedAmount)}</span>
        </div>
      </div>
      <div className="dc-form-actions">
        <button className="cta-btn" onClick={handleSubmit}>Submit</button>
        {activeId && <button className="pill-btn pill-btn-rose" onClick={() => removeEntry(activeId)}>Remove</button>}
        <button className="form-btn form-btn-secondary" onClick={close}>Cancel</button>
      </div>
    </div>
  )

  return (
    <div className="page-enter">
      <PageHeader
        title="VPF Declarations"
        badge={
          <span className="dc-header-stats">
            <span className="dc-stat-chip">{entries.length} declarations</span>
            <span className="dc-stat-chip dc-stat-chip--mint">₹{fmt(totalVpf)} total</span>
          </span>
        }
      />

      <div className="dc-card">
        <div className="dc-card-head">
          <span className="g-card-label">Voluntary Provident Fund</span>
          <button className="dc-new-btn" onClick={openNew}>
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none"><path d="M6 1v10M1 6h10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
            New Declaration
          </button>
        </div>

        {/* New form inline at top */}
        {isNew && renderForm()}

        {/* Entries — two per row on wide screens, one per row on narrow.
            The expanded form for the active row spans the full width. */}
        <div className="dc-grid">
        {entries.map((entry) => (
          <div
            key={entry.id}
            className={`dc-row-wrap${activeId === entry.id ? ' dc-row-wrap--active dc-row-wrap--expanded' : ''}`}
          >
            <button className="dc-row" onClick={() => activeId === entry.id ? close() : openEdit(entry)}>
              <span className="dc-row-month">{entry.month}</span>
              <span className="dc-row-detail">{entry.vpfPct}% of ₹{fmt(entry.vpfSalary)}</span>
              <span className="dc-row-amount">₹{fmt(entry.calculatedAmount)}</span>
              <span className={`dc-row-chevron${activeId === entry.id ? ' open' : ''}`}>›</span>
            </button>
            {activeId === entry.id && renderForm()}
          </div>
        ))}
        </div>

        {entries.length === 0 && !isNew && (
          <div className="dc-empty">
            <span>No declarations yet.</span>
            <button className="pill-btn pill-btn-mint" onClick={openNew}>+ Add your first declaration</button>
          </div>
        )}
      </div>
    </div>
  )
}
