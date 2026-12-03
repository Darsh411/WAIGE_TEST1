import { useState } from 'react'
import PageHeader from '../components/PageHeader'
import DeclarationBlock from '../components/DeclarationBlock'
import { PopoverDateField } from '../components/form'
import './VehicleInformation.css'

interface Vehicle {
  id: string
  vehicleType: string
  engineCapacity: string
  driverSalary: boolean
  fromDate: string
  toDate: string
  ownedBy: string
}

const VEHICLE_TYPES = ['Two Wheeler', 'Four Wheeler']
const ENGINE_CAPACITIES = [
  'Car Engine Capacity up to 16cc',
  'Car Engine Capacity above 16cc',
  'Bike Engine Capacity up to 350cc',
  'Bike Engine Capacity above 350cc',
]
const OWNED_BY_OPTIONS = ['Self', 'Company', 'Leased']

const SAVED_VEHICLES: Vehicle[] = [
  {
    id: '1',
    vehicleType: 'Four Wheeler',
    engineCapacity: 'Car Engine Capacity up to 16cc',
    driverSalary: false,
    fromDate: '2025-04-01',
    toDate: '2026-03-31',
    ownedBy: 'Self',
  },
]

const DECLARATION_TEXT =
  'I hereby declare that the information provided above is true and correct in all aspects. I agree to indemnify the company for any loss/liability that may arise in the information provided by me.'

export default function VehicleInformation() {
  const [vehicles, setVehicles] = useState(SAVED_VEHICLES)
  const [adding, setAdding] = useState(false)
  const [agreed, setAgreed] = useState(false)
  const [draft, setDraft] = useState<Vehicle>({
    id: '', vehicleType: '', engineCapacity: '', driverSalary: false, fromDate: '', toDate: '', ownedBy: '',
  })

  const startAdd = () => {
    setAdding(true)
    setAgreed(false)
    setDraft({ id: '', vehicleType: '', engineCapacity: '', driverSalary: false, fromDate: '', toDate: '', ownedBy: '' })
  }

  const submitVehicle = () => {
    setVehicles((prev) => [...prev, { ...draft, id: String(Date.now()) }])
    setAdding(false)
    setAgreed(false)
  }

  const removeVehicle = (id: string) =>
    setVehicles((prev) => prev.filter((v) => v.id !== id))

  return (
    <div className="page-enter">
      <PageHeader title="Vehicle Information Details" />

      {/* Employee info */}
      <div className="g-card">
        <div className="g-card-head">
          <span className="g-card-label">Employee Details</span>
        </div>
        <div className="g-card-body vi-emp-row">
          <div>
            <span className="field-label">Employee ID</span>
            <div className="readonly-field">VAGPG3001</div>
          </div>
          <div>
            <span className="field-label">Employee Name</span>
            <div className="readonly-field">Mahesh</div>
          </div>
        </div>
      </div>

      {/* Saved vehicles */}
      <div className="g-card">
        <div className="g-card-head">
          <span className="g-card-label">My Vehicles</span>
          {!adding && (
            <button className="pill-btn pill-btn-mint" onClick={startAdd}>+ Add Vehicle</button>
          )}
        </div>

        {vehicles.length === 0 && !adding && (
          <div className="vi-empty">No vehicles added yet. Click &ldquo;+ Add Vehicle&rdquo; to get started.</div>
        )}

        <div className="vi-saved-list">
          {vehicles.map((v) => (
            <div key={v.id} className="vi-saved-row">
              <div className="vi-saved-info">
                <div className="d-bold">{v.vehicleType}</div>
                <div className="vi-saved-meta">
                  {v.engineCapacity}{v.ownedBy && ` · ${v.ownedBy}`}{v.driverSalary && ' · Driver salary included'}
                </div>
              </div>
              <div className="vi-saved-right">
                {v.fromDate && <span className="vi-saved-dates">{v.fromDate} — {v.toDate || 'Present'}</span>}
                <button className="pill-btn pill-btn-rose" onClick={() => removeVehicle(v.id)}>Remove</button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Add new vehicle form */}
      {adding && (
        <div className="g-card detail-enter">
          <div className="g-card-head">
            <span className="g-card-label">New Vehicle</span>
            <button className="pill-btn pill-btn-rose" onClick={() => setAdding(false)}>Cancel</button>
          </div>
          <div className="g-card-body">
            <div className="vi-form-grid">
              <div>
                <span className="field-label">Vehicle Type</span>
                <select className="form-control" value={draft.vehicleType} onChange={(e) => setDraft((d) => ({ ...d, vehicleType: e.target.value }))}>
                  <option value="">-- Select --</option>
                  {VEHICLE_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              <div>
                <span className="field-label">Engine Cubic Capacity (CC)</span>
                <select className="form-control" value={draft.engineCapacity} onChange={(e) => setDraft((d) => ({ ...d, engineCapacity: e.target.value }))}>
                  <option value="">Select an option</option>
                  {ENGINE_CAPACITIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <span className="field-label">Driver Salary</span>
                <div className="vi-toggle-row">
                  <button className={`form-toggle${draft.driverSalary ? ' on' : ''}`} onClick={() => setDraft((d) => ({ ...d, driverSalary: !d.driverSalary }))} />
                  <span style={{ fontSize: 'var(--fs-sm)', color: 'var(--muted)' }}>{draft.driverSalary ? 'Yes' : 'No'}</span>
                </div>
              </div>
              <div>
                <span className="field-label">From Date</span>
                <PopoverDateField value={draft.fromDate} onChange={(v) => setDraft((d) => ({ ...d, fromDate: v }))} />
              </div>
              <div>
                <span className="field-label">To Date</span>
                <PopoverDateField value={draft.toDate} onChange={(v) => setDraft((d) => ({ ...d, toDate: v }))} />
              </div>
              <div>
                <span className="field-label">Owned By</span>
                <select className="form-control" value={draft.ownedBy} onChange={(e) => setDraft((d) => ({ ...d, ownedBy: e.target.value }))}>
                  <option value="">-- Select --</option>
                  {OWNED_BY_OPTIONS.map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
              </div>
            </div>
          </div>
          <div className="g-card-head"><span className="g-card-label">Declaration</span></div>
          <DeclarationBlock
            text={DECLARATION_TEXT}
            agreed={agreed}
            onAgreeChange={setAgreed}
            onSubmit={submitVehicle}
            disabled={!draft.vehicleType}
          />
        </div>
      )}
    </div>
  )
}
