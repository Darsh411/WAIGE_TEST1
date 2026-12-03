import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import DeclareInvestmentsV2 from './DeclareInvestmentsV2'

/**
 * Covers the `taxiv` payload this screen builds. The API replaces the
 * declaration wholesale, so a dropped container is a deletion — every
 * container the struct defines has to go out on every submit, including the
 * ones this screen does not collect yet.
 */

const execute = vi.fn(async () => ({ docno: 'TAX-1' }))
const declareTax = vi.fn(async () => null)
const navigate = vi.fn()

vi.mock('react-router-dom', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-router-dom')>()),
  useNavigate: () => navigate,
}))

vi.mock('../../context/employee-context', () => ({
  useEmployee: () => ({
    companyCode: 'PAY',
    companyId: 1,
    branchId: 1,
    employeeMainId: 1,
    financialYear: '2026-2027',
    payPeriod: 'APR-2026',
  }),
}))

vi.mock('../../services/employee.service', () => ({
  employeeService: { declareTax: () => declareTax() },
}))

vi.mock('../../services/forms.service', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('../../services/forms.service')>()
  return {
    ...actual,
    formsService: { execute: (...a: unknown[]) => execute(...(a as [])) },
  }
})

type Params = Record<string, Record<string, Record<string, string>>>

const submitAndCapture = async (): Promise<Params> => {
  render(<DeclareInvestmentsV2 />)

  // Submit stays disabled until the declaration is agreed to.
  fireEvent.click(await screen.findByRole('checkbox'))

  const save = await screen.findByRole('button', { name: /submit/i })
  expect(save).toBeEnabled()
  fireEvent.click(save)

  await waitFor(() => expect(execute).toHaveBeenCalled())
  return execute.mock.calls[0][1] as unknown as Params
}

describe('DeclareInvestmentsV2 — taxiv payload', () => {
  beforeEach(() => {
    execute.mockClear()
    declareTax.mockClear()
  })

  it('sends every container the struct defines, dc3 excluded', async () => {
    const params = await submitAndCapture()

    expect(Object.keys(params).sort()).toEqual(
      ['dc1', 'dc10', 'dc2', 'dc4', 'dc5', 'dc6', 'dc7', 'dc8', 'dc9'].sort()
    )
    expect(params).not.toHaveProperty('dc3')
  })

  it('sends an empty rent row when no rent was declared', async () => {
    const params = await submitAndCapture()

    // An untouched blank row must not be stored as a real declaration, but
    // the container still has to be present.
    expect(Object.keys(params.dc2)).toEqual(['row1'])
    expect(params.dc2.row1.rentpermonth).toBe('')
    expect(params.dc2.row1.landlord_name).toBe('')
  })

  it('formats every declared amount to two decimals', async () => {
    const params = await submitAndCapture()

    for (const container of ['dc4', 'dc5', 'dc6'] as const) {
      for (const row of Object.values(params[container])) {
        const amount = row.actamt_80c ?? row.actamt_80ccd ?? row.actamt_inc
        expect(amount).toMatch(/^\d+\.\d{2}$/)
      }
    }
  })

  it('updates the stored declaration rather than inserting a second', async () => {
    // Whatever the API names the key, an id-shaped field must be picked up:
    // posting with recordid '0' is what triggers "Duplicate Record".
    declareTax.mockResolvedValueOnce({ record_id: '4821', sections: [] } as never)

    await submitAndCapture()

    expect(execute.mock.calls[0][2]).toMatchObject({ recordid: '4821' })
  })

  it('finds the record id even when it is nested in the response', async () => {
    // The GET shape is undocumented; the id is not always top-level.
    declareTax.mockResolvedValueOnce({
      sections: [{ name: '80C', meta: { record_id: '9912' } }],
    } as never)

    await submitAndCapture()

    expect(execute.mock.calls[0][2]).toMatchObject({ recordid: '9912' })
  })

  it('inserts when no declaration is stored yet', async () => {
    await submitAndCapture()

    // recordid omitted — the service defaults to '0' (insert).
    const options = execute.mock.calls[0][2] as { recordid?: string } | undefined
    expect(options?.recordid).toBeUndefined()
  })

  it('explains a duplicate-record rejection instead of echoing the server', async () => {
    execute.mockRejectedValueOnce({
      isAxiosError: true,
      message: 'Request failed',
      response: {
        status: 422,
        data: {
          errors: [
            {
              field: 'duplicatechk',
              message: 'Field Duplicate Values are not allowed in Duplicate Record',
            },
          ],
        },
      },
    })

    render(<DeclareInvestmentsV2 />)
    fireEvent.click(await screen.findByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: /^submit$/i }))

    expect(
      await screen.findByText(/already saved for this period/i)
    ).toBeInTheDocument()
  })

  it('sends the full particular list the server accepts', async () => {
    const params = await submitAndCapture()

    /* /execute validates every label against its own list and rejects the
       row on any other spelling, so the counts must match the struct. */
    expect(Object.keys(params.dc4)).toHaveLength(38)
    // 29, not the struct's 31: two dc5 rows come back in the response but
    // are rejected as input — see the note on SECTION_OTHER.
    expect(Object.keys(params.dc5)).toHaveLength(29)
    expect(Object.keys(params.dc6)).toHaveLength(5)

    const other = Object.values(params.dc5).map((r) => r.particulars_80ccd)
    expect(other).not.toContain('New Pension Scheme - Employer Contribution')
    expect(other).not.toContain('Provision (ii) TO Section 17(2)')

    // Spot-check labels the server previously rejected.
    const labels = Object.values(params.dc4).map((r) => r.particulars_80c)
    expect(labels).toContain('Public Provident Fund')
    expect(labels).not.toContain('Public Provident Fund (PPF)')
    expect(labels).toContain('Sukanya Samriddhi Account Deposit Scheme')
    expect(labels).not.toContain('ULIP')
  })

  it('pairs each amount with its particular label', async () => {
    const params = await submitAndCapture()

    for (const row of Object.values(params.dc4)) {
      expect(row.particulars_80c).toBeTruthy()
    }
    for (const row of Object.values(params.dc5)) {
      expect(row.particulars_80ccd).toBeTruthy()
    }
  })

  it('sends the property containers present but empty when nothing is declared', async () => {
    const params = await submitAndCapture()

    // Fields the screen does not collect at all stay empty strings, and the
    // collected-but-untouched ones go as zero — either way the container is
    // present, since a missing one is treated as a deletion.
    expect(params.dc7.row1.sop_address).toBe('')
    expect(params.dc7.row1.sop_lender_name).toBe('')
    expect(params.dc8.row1.lop_property_addr).toBe('')
    expect(params.dc9.row1.ped_compname).toBe('')
    expect(params.dc10.row1.dummy2).toBe('')
  })
})
