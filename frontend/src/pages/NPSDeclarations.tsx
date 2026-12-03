import { useState } from 'react'
import PageHeader from '../components/PageHeader'
import './NPSDeclarations.css'

interface NPSEntry {
  id: string
  month: string
  npsSalary: number
  npsPct: number
  npsAmount: number
  pran: string
}

const INITIAL_ENTRIES: NPSEntry[] = [
  { id: '1', month: '', npsSalary: 0, npsPct: 0, npsAmount: 0, pran: '' },
]

const MONTHS = [
  'January 2026', 'February 2026', 'March 2026', 'April 2026',
  'May 2026', 'June 2026', 'July 2026', 'August 2026',
  'September 2026', 'October 2026', 'November 2026', 'December 2026',
]

const fmt = (n: number) => n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export default function NPSDeclarations() {
  const [entries, setEntries] = useState(INITIAL_ENTRIES)
  const [activeId, setActiveId] = useState<string | null>(null)
  const [isNew, setIsNew] = useState(false)

  const [form, setForm] = useState({
    month: 'June 2026',
    npsSalary: 60000,
    npsPct: 0,
    pran: '',
  })

  const npsAmount = (form.npsSalary * form.npsPct) / 100
  const totalNps = entries.reduce((s, e) => s + e.npsAmount, 0)

  const openEdit = (entry: NPSEntry) => {
    setIsNew(false)
    setActiveId(entry.id)
    setForm({ month: entry.month, npsSalary: entry.npsSalary, npsPct: entry.npsPct, pran: entry.pran })
  }

  const openNew = () => {
    setActiveId(null)
    setIsNew(true)
    setForm({ month: '', npsSalary: 60000, npsPct: 0, pran: '' })
  }

  const close = () => {
    setActiveId(null)
    setIsNew(false)
  }

  const handleSubmit = () => {
    if (activeId) {
      setEntries((prev) =>
        prev.map((e) => e.id === activeId ? { ...e, month: form.month, npsSalary: form.npsSalary, npsPct: form.npsPct, npsAmount, pran: form.pran } : e)
      )
    } else if (isNew && form.month) {
      setEntries((prev) => [
        { id: String(Date.now()), month: form.month, npsSalary: form.npsSalary, npsPct: form.npsPct, npsAmount, pran: form.pran },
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
          <span className="dc-strip-label">NPS Salary</span>
          <span className="dc-strip-val">₹{fmt(form.npsSalary)}</span>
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
          <label className="field-label">NPS Percentage (%)</label>
          <input type="number" className="form-control" value={form.npsPct} onChange={(e) => setForm((f) => ({ ...f, npsPct: parseFloat(e.target.value) || 0 }))} />
        </div>
        <div className="dc-field" style={{ gridColumn: '1 / -1' }}>
          <label className="field-label">PRAN Number</label>
          <input type="text" className="form-control" placeholder="Enter PRAN number" value={form.pran} onChange={(e) => setForm((f) => ({ ...f, pran: e.target.value }))} />
        </div>
        <div className="dc-field dc-field--result">
          <span className="dc-result-label">NPS Contribution</span>
          <span className="dc-result-value">₹{fmt(npsAmount)}</span>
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
        title="NPS Declarations"
        badge={
          <span className="dc-header-stats">
            <span className="dc-stat-chip">{entries.length} declarations</span>
            <span className="dc-stat-chip dc-stat-chip--mint">₹{fmt(totalNps)} total</span>
          </span>
        }
      />

      <div className="dc-card">
        <div className="dc-card-head">
          <span className="g-card-label">National Pension System</span>
          <button className="dc-new-btn" onClick={openNew}>
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none"><path d="M6 1v10M1 6h10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
            New Declaration
          </button>
        </div>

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
              <span className="dc-row-month">{entry.month || 'Not set'}</span>
              <span className="dc-row-detail">
                {entry.npsPct > 0 ? `${entry.npsPct}% of ₹${fmt(entry.npsSalary)}` : 'No contribution set'}
              </span>
              <span className="dc-row-amount">₹{fmt(entry.npsAmount)}</span>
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
