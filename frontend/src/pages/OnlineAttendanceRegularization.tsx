import { useState } from 'react'
import PageHeader from '../components/PageHeader'
import './OnlineAttendanceRegularization.css'
import { PopoverDateField } from '../components/form'

const ATTENDANCE_TYPES = [
  { value: 'full-day', label: 'Full Day' },
  { value: 'half-day', label: 'Half Day' },
]

export default function OnlineAttendanceRegularization() {
  const [form, setForm] = useState({
    date: '',
    type: '',
    remarks: '',
  })

  const update = (field: string, value: string) =>
    setForm((f) => ({ ...f, [field]: value }))

  const canSubmit = form.date && form.type

  return (
    <div className="page-enter">
      <PageHeader title="Online Attendance Regularization" />

      {/* Regularization Form */}
      <div className="g-card">
        <div className="g-card-head">
          <span className="g-card-label">Regularize Attendance</span>
        </div>
        <div className="g-card-body">
          <div className="oar-form">
            <div className="oar-row">
              <div className="oar-field">
                <span className="field-label di-req">Attendance Date</span>
                <PopoverDateField
                  value={form.date}
                  onChange={(value) => update('date', value)}
                />
              </div>
              <div className="oar-field">
                <span className="field-label di-req">Attendance Type</span>
                <select
                  className="form-control"
                  value={form.type}
                  onChange={(e) => update('type', e.target.value)}
                >
                  <option value="">Select an option</option>
                  {ATTENDANCE_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>{t.label}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="oar-field">
              <span className="field-label">Remarks</span>
              <input
                type="text"
                className="form-control"
                placeholder="Reason for regularization..."
                value={form.remarks}
                onChange={(e) => update('remarks', e.target.value)}
              />
            </div>
            {/* Standard action row: secondary first, Submit last — see .form-actions. */}
            <div className="form-actions">
              <button
                type="button"
                className="form-btn form-btn-secondary"
                onClick={() => setForm({ date: '', type: '', remarks: '' })}
              >
                Cancel
              </button>
              <button type="button" className="cta-btn" disabled={!canSubmit}>
                Submit
              </button>
            </div>
          </div>
        </div>
      </div>

    </div>
  )
}
