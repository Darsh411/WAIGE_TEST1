import { useLocation } from 'react-router-dom'
import RegularizationForm from '../components/RegularizationForm'
import './Regularization.css'

/** Set by Attendance (Standard Hours)'s Regularize button. */
interface RegularizationLocationState {
  fromDate?: string
}

export default function Regularization() {
  const { state } = useLocation()
  const fromDate = (state as RegularizationLocationState | null)?.fromDate

  return (
    <div className="regularization">
      <div className="view-head">
        <h1 className="view-title">Attendance Regularization</h1>
      </div>

      <div className="reg-card">
        <div className="reg-card-body">
          <RegularizationForm defaults={fromDate ? { fromDate } : undefined} />
        </div>
      </div>
    </div>
  )
}
