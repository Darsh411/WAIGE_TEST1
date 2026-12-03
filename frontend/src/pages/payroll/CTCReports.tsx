import { useState } from 'react'
import { PageHead } from '../../components/reports'
import AppIcon from '../../components/AppIcon'
import {
  FormInput,
  FormSelect,
  PopoverDateField,
} from '../../components/form'
import './CTCReports.css'

const PAY_PERIODS = [
  { value: '2026-06', label: 'June 2026' },
  { value: '2026-05', label: 'May 2026' },
  { value: '2026-04', label: 'April 2026' },
]

export default function CTCReports() {
  const [employeeId, setEmployeeId] = useState('VAGPG3001')
  const [employeeName, setEmployeeName] = useState('Mahesh')
  const [doj, setDoj] = useState('2025-04-01')
  const [payPeriod, setPayPeriod] = useState('2026-06')

  const downloadCurrent = () => {
    console.log('download:current-ctc', { employeeId, employeeName, doj, payPeriod })
  }

  const downloadFlexi = () => {
    console.log('download:flexi-breakup', { employeeId, employeeName, doj, payPeriod })
  }

  return (
    <div className="report-page">
      <PageHead title="CTC Reports" />

      <section className="ctc-reports-card">
        <div className="ctc-reports-body">
          <div className="ctc-filters">
            <FormInput label="Employee Id" value={employeeId} onChange={setEmployeeId} />
            <FormInput label="Employee Name" value={employeeName} onChange={setEmployeeName} />
            <PopoverDateField label="Date of Joining" value={doj} onChange={setDoj} />
            <FormSelect
              label="Salary Pay Period"
              value={payPeriod}
              options={PAY_PERIODS}
              onChange={setPayPeriod}
            />
          </div>

          <div className="ctc-reports-divider" />

          <div className="ctc-reports-tiles">
            <button type="button" className="ctc-report-tile" onClick={downloadCurrent}>
              <span className="ctc-report-tile-icon" aria-hidden="true"><AppIcon name="check" size={12} /></span>
              <span className="ctc-report-tile-title">Current CTC Report</span>
            </button>

            <button type="button" className="ctc-report-tile" onClick={downloadFlexi}>
              <span className="ctc-report-tile-icon" aria-hidden="true"><AppIcon name="check" size={12} /></span>
              <span className="ctc-report-tile-title">Flexi Breakup Report</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  )
}
