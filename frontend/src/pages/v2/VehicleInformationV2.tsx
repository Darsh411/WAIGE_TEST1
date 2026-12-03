import { useEffect, useState } from 'react'
import PageHeader from '../../components/PageHeader'
import AppIcon from '../../components/AppIcon'
import DeclarationBlock from '../../components/DeclarationBlock'
import DataState from '../../components/DataState'
import { useEmployee } from '../../context/employee-context'
import { useApiResource } from '../../hooks/useApiResource'
import { employeeService } from '../../services/employee.service'
import type { VehicleInfoItem } from '../../types/employee'
import '../../styles/v2-shared.css'
import { PopoverDateField } from '../../components/form'
import './VehicleInformationV2.css'
import PageLoader from '../../components/PageLoader'

/* ─── helpers ─── */

const fmtDate = (iso: string) => {
  if (!iso) return ''
  const [y, m, d] = iso.split('-')
  return `${d}/${m}/${y}`
}

/* ─── types ─── */

interface Vehicle {
  id: string
  vehicleType: string
  engineCapacity: string
  driverSalary: boolean
  fromDate: string
  toDate: string
  ownedBy: string
}

// Map a raw vehicle-information-report row (§6.8) to the page view model.
const toVehicle = (v: VehicleInfoItem, i: number): Vehicle => ({
  id: `${v.empid}-${i}`,
  vehicleType: v.vechile_type,
  engineCapacity: v.engine_capacity,
  driverSalary: Number(v.driver_salary) > 0,
  fromDate: v.fromdt,
  toDate: v.todt,
  ownedBy: v.ownedby,
})

const VEHICLE_TYPES = ['Two Wheeler', 'Four Wheeler']
const ENGINE_CAPACITIES = ['≤1600cc', '>1600cc']
const OWNED_BY_OPTIONS = ['Self', 'Company']

const DECLARATION_TEXT =
  'I hereby declare that the information provided above is true and correct in all aspects. I agree to indemnify the company for any loss/liability that may arise from the information provided by me.'

const STEPS = ['Vehicle Details', 'Declaration & Submit'] as const

const emptyDraft = (): Vehicle => ({
  id: '',
  vehicleType: '',
  engineCapacity: '',
  driverSalary: false,
  fromDate: '',
  toDate: '',
  ownedBy: '',
})

/* ─── component ─── */

export default function VehicleInformationV2() {
  const { employeeId, financialYear, loading: contextLoading } = useEmployee()
  const [step, setStep] = useState<1 | 2>(1)
  const [vehicles, setVehicles] = useState<Vehicle[]>([])
  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draft, setDraft] = useState<Vehicle>(emptyDraft)
  const [agreed, setAgreed] = useState(false)

  // Load the employee's vehicle entitlements (§6.8). The add/edit/submit flow
  // below stays client-side — the read-only API exposes no write endpoint.
  const { data, loading, error, reload } = useApiResource<VehicleInfoItem[]>(
    () => employeeService.vehicleInformationReport(employeeId as string),
    [employeeId],
    Boolean(employeeId)
  )

  const empName = data?.[0]?.empname ?? ''

  useEffect(() => {
    if (data) setVehicles(data.map(toVehicle))
  }, [data])

  /* modal actions */
  const openAddModal = () => {
    setEditingId(null)
    setDraft(emptyDraft())
    setModalOpen(true)
  }

  const openEditModal = (v: Vehicle) => {
    setEditingId(v.id)
    setDraft({ ...v })
    setModalOpen(true)
  }

  const closeModal = () => {
    setModalOpen(false)
    setEditingId(null)
  }

  const saveVehicle = () => {
    if (editingId) {
      setVehicles((prev) =>
        prev.map((v) => (v.id === editingId ? { ...draft } : v))
      )
    } else {
      setVehicles((prev) => [...prev, { ...draft, id: String(Date.now()) }])
    }
    closeModal()
  }

  const removeVehicle = (id: string) =>
    setVehicles((prev) => prev.filter((v) => v.id !== id))

  const handleSubmit = () => {
    // future: submit to API
    setAgreed(false)
  }

  /* card description */
  const vehicleDesc = (v: Vehicle) =>
    `${fmtDate(v.fromDate)} → ${fmtDate(v.toDate)} · ${v.ownedBy} · Driver: ${v.driverSalary ? 'Yes' : 'No'}`

  // One loading state for the whole screen: the spinner stands in for the
  // content instead of appearing beside it.
  if (contextLoading || loading) return <PageLoader />

  return (
    <div className="page-enter">
      <PageHeader
        title="Vehicle Information"
        subtitle={financialYear ? `FY ${financialYear}` : undefined}
      />

      {/* ─── Stepper ─── */}
      <div className="v2-stepper">
        {STEPS.map((label, i) => {
          const num = (i + 1) as 1 | 2
          const done = step > num
          const active = step === num
          return (
            <div key={label} style={{ display: 'contents' }}>
              <div
                className={`v2-step${active ? ' v2-step--active' : ''}${done ? ' v2-step--done' : ''}`}
                onClick={() => {
                  if (done) setStep(num)
                }}
              >
                <span className="v2-step-num">{done ? <AppIcon name="check" size={12} /> : num}</span>
                {label}
              </div>
              {i < STEPS.length - 1 && (
                <div className={`v2-step-line${done ? ' v2-step-line--done' : ''}`} />
              )}
            </div>
          )
        })}
      </div>

      {/* ═══════ Step 1 — Vehicle Details ═══════ */}
      {step === 1 && (
        <div className="viv2-step-content">
          {/* Employee info strip */}
          <div className="v2-info-strip">
            <div className="v2-info-cell">
              <span className="v2-info-label">Employee ID</span>
              <span className="v2-info-value">{employeeId ?? '—'}</span>
            </div>
            <div className="v2-info-cell">
              <span className="v2-info-label">Employee Name</span>
              <span className="v2-info-value">{empName || '—'}</span>
            </div>
          </div>

          {/* Vehicle card list */}
          <div className="viv2-vehicle-section">
            <div className="viv2-vehicle-section-head">
              <span className="viv2-vehicle-section-title">My Vehicles</span>
              <button className="v2-fab" onClick={openAddModal}>
                + Add Vehicle
              </button>
            </div>

            {(loading || error) && (
              <DataState loading={loading} error={error} onRetry={reload} />
            )}

            {!loading && !error && vehicles.length === 0 ? (
              <div className="v2-empty">
                <span className="v2-empty-icon"><AppIcon name="car" size={22} /></span>
                No vehicles added yet. Click &ldquo;+ Add Vehicle&rdquo; to get started.
              </div>
            ) : (
              <div className="v2-card-list">
                {vehicles.map((v) => (
                  <div
                    key={v.id}
                    className="v2-card-item"
                    onClick={() => openEditModal(v)}
                  >
                    <div className="v2-card-icon"><AppIcon name="car" size={18} /></div>
                    <div className="v2-card-body">
                      <div className="v2-card-title">
                        {v.vehicleType} — {v.engineCapacity}
                      </div>
                      <div className="v2-card-desc">{vehicleDesc(v)}</div>
                    </div>
                    <div className="v2-card-end">
                      <span className="v2-card-tag v2-card-tag--mint">ACTIVE</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Next button */}
          <div className="viv2-nav">
            <div />
            <button
              className="cta-btn"
              disabled={vehicles.length === 0}
              onClick={() => setStep(2)}
            >
              Next &rarr;
            </button>
          </div>
        </div>
      )}

      {/* ═══════ Step 2 — Declaration & Submit ═══════ */}
      {step === 2 && (
        <div className="viv2-step-content">
          {/* Summary card list — readonly */}
          <div className="v2-section">
            <div className="v2-section-head">
              <span style={{ fontFamily: 'var(--font-display)', fontWeight: 600, color: 'var(--text)' }}>
                Vehicles Summary
              </span>
              <span className="v2-badge v2-badge--mint">
                {vehicles.length} vehicle{vehicles.length !== 1 ? 's' : ''}
              </span>
            </div>
            <div className="v2-section-body">
              <div className="v2-card-list">
                {vehicles.map((v) => (
                  <div key={v.id} className="v2-card-item v2-card-item--static">
                    <div className="v2-card-icon"><AppIcon name="car" size={18} /></div>
                    <div className="v2-card-body">
                      <div className="v2-card-title">
                        {v.vehicleType} — {v.engineCapacity}
                      </div>
                      <div className="v2-card-desc">{vehicleDesc(v)}</div>
                    </div>
                    <div className="v2-card-end">
                      <span className="v2-card-tag v2-card-tag--mint">ACTIVE</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Declaration */}
          <div className="v2-section" style={{ marginTop: 20 }}>
            <div className="v2-section-head">
              <span style={{ fontFamily: 'var(--font-display)', fontWeight: 600, color: 'var(--text)' }}>
                Declaration
              </span>
            </div>
            <DeclarationBlock
              text={DECLARATION_TEXT}
              agreed={agreed}
              onAgreeChange={setAgreed}
              onSubmit={handleSubmit}
              disabled={vehicles.length === 0}
            />
          </div>

          {/* Back button */}
          <div className="viv2-nav">
            <button className="form-btn form-btn-secondary" onClick={() => setStep(1)}>
              &larr; Back
            </button>
            <div />
          </div>
        </div>
      )}

      {/* ═══════ Add / Edit Vehicle Modal ═══════ */}
      {modalOpen && (
        <div className="v2-overlay" onClick={closeModal}>
          <div className="v2-modal" onClick={(e) => e.stopPropagation()}>
            <div className="v2-modal-head">
              <div>
                <div className="v2-modal-title">
                  {editingId ? 'Edit Vehicle' : 'Add Vehicle'}
                </div>
                <div className="v2-modal-subtitle">
                  Fill in the vehicle details below
                </div>
              </div>
              <button className="v2-modal-close" onClick={closeModal}>
                &times;
              </button>
            </div>

            <div className="v2-modal-body">
              <div className="v2-form-grid">
                {/* Vehicle Type */}
                <div>
                  <span className="field-label">Vehicle Type</span>
                  <select
                    className="form-control"
                    value={draft.vehicleType}
                    onChange={(e) => setDraft((d) => ({ ...d, vehicleType: e.target.value }))}
                  >
                    <option value="">-- Select --</option>
                    {VEHICLE_TYPES.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>

                {/* Engine Capacity */}
                <div>
                  <span className="field-label">Engine Capacity</span>
                  <select
                    className="form-control"
                    value={draft.engineCapacity}
                    onChange={(e) => setDraft((d) => ({ ...d, engineCapacity: e.target.value }))}
                  >
                    <option value="">-- Select --</option>
                    {ENGINE_CAPACITIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>

                {/* Driver Salary toggle */}
                <div>
                  <span className="field-label">Driver Salary</span>
                  <div className="viv2-toggle-wrap">
                    <button
                      type="button"
                      className={`viv2-toggle${draft.driverSalary ? ' viv2-toggle--on' : ''}`}
                      onClick={() => setDraft((d) => ({ ...d, driverSalary: !d.driverSalary }))}
                      aria-label="Toggle driver salary"
                    />
                    <span className="viv2-toggle-label">{draft.driverSalary ? 'Yes' : 'No'}</span>
                  </div>
                </div>

                {/* From Date */}
                <div>
                  <span className="field-label">From Date</span>
                  <PopoverDateField
                    value={draft.fromDate}
                    onChange={(value) => setDraft((d) => ({ ...d, fromDate: value }))}
                  />
                </div>

                {/* To Date */}
                <div>
                  <span className="field-label">To Date</span>
                  <PopoverDateField
                    value={draft.toDate}
                    onChange={(value) => setDraft((d) => ({ ...d, toDate: value }))}
                  />
                </div>

                {/* Owned By */}
                <div>
                  <span className="field-label">Owned By</span>
                  <select
                    className="form-control"
                    value={draft.ownedBy}
                    onChange={(e) => setDraft((d) => ({ ...d, ownedBy: e.target.value }))}
                  >
                    <option value="">-- Select --</option>
                    {OWNED_BY_OPTIONS.map((o) => (
                      <option key={o} value={o}>{o}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Remove button for edit mode */}
              {editingId && (
                <div style={{ marginTop: 20, textAlign: 'right' }}>
                  <button
                    className="pill-btn pill-btn-rose"
                    onClick={() => {
                      removeVehicle(editingId)
                      closeModal()
                    }}
                  >
                    Remove Vehicle
                  </button>
                </div>
              )}
            </div>

            <div className="v2-modal-footer">
              <button className="form-btn form-btn-secondary" onClick={closeModal}>
                Cancel
              </button>
              <button
                className="cta-btn"
                disabled={!draft.vehicleType}
                onClick={saveVehicle}
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
