import { useState } from 'react'
import { useApiResource } from '../../hooks/useApiResource'
import { employeeService } from '../../services/employee.service'
import DataState from '../../components/DataState'
import HtmlReport from '../../components/HtmlReport'
import { PageHead } from '../../components/reports'
import { FormSelect, FormDateField } from '../../components/form'
import './SlabDetails.css'
import PageLoader from '../../components/PageLoader'

// §6.12 Slab Details — GET /employees/slab-details
// All three parameters are caller-supplied (they are not part of the employee
// context), so the page drives them from a small filter bar. The response is
// a pre-rendered HTML table (`get_slab_html_mk`).

// Values are what the API expects, not display shorthand: 'INDIA', and the
// slab names exactly as published.
const COUNTRIES = [{ value: 'INDIA', label: 'India' }]

const REPORTS = [
  { value: 'TAXABLE INCOME SLAB', label: 'Taxable Income Slab' },
  { value: 'PT Slab', label: 'Professional Tax Slab' },
  { value: 'PF Rate Slab', label: 'PF Rate Slab' },
  { value: 'ESI Slab', label: 'ESI Slab' },
  { value: 'LWF SLAB', label: 'LWF Slab' },
]

const toIsoDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export default function SlabDetails() {
  const [country, setCountry] = useState('INDIA')
  const [reportName, setReportName] = useState('TAXABLE INCOME SLAB')
  const [asOnDate, setAsOnDate] = useState(toIsoDate(new Date()))

  const ready = Boolean(country && reportName && asOnDate)

  const { data, loading, error, reload } = useApiResource<string | null>(
    () =>
      employeeService.slabDetails({
        char_country: country,
        date_asondate: asOnDate,
        char_reportname: reportName,
      }),
    [country, reportName, asOnDate],
    ready
  )

  // One loading state for the whole screen: the spinner stands in for the
  // content instead of appearing beside it.
  if (loading) return <PageLoader />

  return (
    <div className="report-page wide-page">
      <PageHead title="Slab Details" sub="Statutory slab configuration" />

      <div className="slab-filters">
        <FormSelect
          label="Country"
          value={country}
          onChange={setCountry}
          options={COUNTRIES}
        />
        <FormSelect
          label="Report"
          value={reportName}
          onChange={setReportName}
          options={REPORTS}
        />
        <FormDateField label="As on date" value={asOnDate} onChange={setAsOnDate} />
      </div>

      <DataState
        loading={loading}
        error={error}
        isEmpty={ready && !data}
        onRetry={reload}
        emptyText="No slab details found for this selection."
      />

      {!loading && !error && data && (
        <HtmlReport html={data} label="Slab details report" />
      )}
    </div>
  )
}
