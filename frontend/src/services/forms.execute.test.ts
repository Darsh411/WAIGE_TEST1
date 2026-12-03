import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest'

vi.mock('./api', () => ({
  default: { get: vi.fn(), post: vi.fn() },
}))

vi.mock('./session', () => ({
  getEmployeeId: () => '10307',
}))

import { formsService, FORMS, headerRow, toSubmitError } from './forms.service'
import api from './api'
import { ENDPOINTS } from './endpoints'

const post = api.post as Mock

/* The three write screens submit through POST /v1/execute. These pin the
 * envelope and the struct names against the documented sample bodies, so a
 * rename or a dropped container fails here rather than in the payroll system. */

describe('POST /v1/execute — struct names', () => {
  it('uses the documented struct name for each screen', () => {
    expect(FORMS.leaveRequest).toBe('lvrqe')
    expect(FORMS.attendanceRegularization).toBe('sdreg')
    expect(FORMS.declareTax).toBe('taxiv')
  })
})

describe('POST /v1/execute — leave request (lvrqe)', () => {
  beforeEach(() => vi.clearAllMocks())

  it('sends the documented dc1/dc2 body for a new request', async () => {
    post.mockResolvedValue({ data: { id: 1, docno: 'LV-1' } })

    await formsService.execute(FORMS.leaveRequest, {
      dc1: {
        row1: {
          leave_type: 'CASUAL LEAVES (CL)',
          leave_from: '2026-09-10',
          from_session: 'Full Day',
          leave_to: '2026-09-10',
          to_session: 'Full Day',
          date_split_up: 'F',
          tbl_split_leave: '',
          reason: 'Test API',
        },
      },
      dc2: { row1: { doctype: '', AxpFile_leaveattach: '' } },
    })

    expect(post).toHaveBeenCalledWith(ENDPOINTS.forms.execute, {
      type: 'form',
      name: 'lvrqe',
      username: '10307',
      recordid: '0',
      apiParams: {
        dc1: {
          row1: {
            leave_type: 'CASUAL LEAVES (CL)',
            leave_from: '2026-09-10',
            from_session: 'Full Day',
            leave_to: '2026-09-10',
            to_session: 'Full Day',
            date_split_up: 'F',
            tbl_split_leave: '',
            reason: 'Test API',
          },
        },
        dc2: { row1: { doctype: '', AxpFile_leaveattach: '' } },
      },
    })
  })

  it('sends an attachment as a multipart part named for its cell', async () => {
    post.mockResolvedValue({ data: { id: 2 } })
    const file = new File(['x'], 'certificate.pdf', { type: 'application/pdf' })

    await formsService.executeWithFiles(
      FORMS.leaveRequest,
      { dc1: { row1: { reason: 'Sick' } } },
      { 'dc2.row1.AxpFile_leaveattach': file }
    )

    const [url, body] = post.mock.calls[0]
    expect(url).toBe(ENDPOINTS.forms.execute)
    expect(body).toBeInstanceOf(FormData)

    // The envelope travels as a text part called `payload`.
    const envelope = JSON.parse((body as FormData).get('payload') as string)
    expect(envelope.name).toBe('lvrqe')
    expect(envelope.recordid).toBe('0')

    const sent = (body as FormData).get('dc2.row1.AxpFile_leaveattach')
    expect(sent).toBeInstanceOf(File)
    expect((sent as File).name).toBe('certificate.pdf')
  })

  it('strips the JSON Content-Type so the browser sets the multipart boundary', async () => {
    post.mockResolvedValue({ data: {} })
    const file = new File(['x'], 'a.pdf')

    await formsService.executeWithFiles(
      FORMS.leaveRequest,
      { dc1: { row1: {} } },
      { 'dc2.row1.AxpFile_leaveattach': file }
    )

    const config = post.mock.calls[0][2]
    const headers: Record<string, unknown> = { 'Content-Type': 'application/json' }
    config.transformRequest[0](new FormData(), headers)
    expect(headers['Content-Type']).toBeUndefined()
  })
})

describe('POST /v1/execute — attendance regularization (sdreg)', () => {
  beforeEach(() => vi.clearAllMocks())

  it('sends one header row, no grid', async () => {
    post.mockResolvedValue({ data: { id: 5 } })

    await formsService.execute(
      FORMS.attendanceRegularization,
      headerRow({
        attendance_date: '2026-09-02',
        attendance_date_to: '2026-09-02',
        intime: '6:00 AM',
        outtime: '3:00 PM',
        remarks: 'I went to clinet location',
      })
    )

    expect(post).toHaveBeenCalledWith(ENDPOINTS.forms.execute, {
      type: 'form',
      name: 'sdreg',
      username: '10307',
      recordid: '0',
      apiParams: {
        dc1: {
          row1: {
            attendance_date: '2026-09-02',
            attendance_date_to: '2026-09-02',
            intime: '6:00 AM',
            outtime: '3:00 PM',
            remarks: 'I went to clinet location',
          },
        },
      },
    })
  })
})

describe('POST /v1/execute — declare tax (taxiv)', () => {
  beforeEach(() => vi.clearAllMocks())

  it('carries every container the struct defines, including the empty ones', async () => {
    post.mockResolvedValue({ data: { id: 9 } })

    await formsService.execute(FORMS.declareTax, {
      dc1: { row1: { school_childern_cnt: '', hostel_children_cnt: '' } },
      dc2: { row1: { fromdt: '2026-04-01', todt: '2027-03-31' } },
      dc4: { row1: { particulars_80c: 'Provident Fund', actamt_80c: '0.00' } },
      dc5: { row1: { particulars_80ccd: 'Donations', actamt_80ccd: '0.00' } },
      dc6: { row1: { particulars_inc: 'NSC Interest', actamt_inc: '0.00' } },
      dc7: { row1: { first_res_property: '' } },
      dc8: { row1: { lop_property_addr: '' } },
      dc9: { row1: { ped_compname: '' } },
      dc10: { row1: { dummy2: '' } },
    })

    const sent = post.mock.calls[0][1]
    expect(sent.name).toBe('taxiv')
    // The API replaces the declaration wholesale, so a dropped container is a
    // deletion. dc3 is genuinely absent from the documented body.
    expect(Object.keys(sent.apiParams).sort()).toEqual(
      ['dc1', 'dc10', 'dc2', 'dc4', 'dc5', 'dc6', 'dc7', 'dc8', 'dc9'].sort()
    )
  })
})

describe('toSubmitError', () => {
  const axiosErr = (status: number, data: unknown) => ({
    isAxiosError: true,
    message: 'Request failed',
    response: { status, data },
  })

  it('keys field messages by the last path segment of a grid path', () => {
    const failure = toSubmitError(
      axiosErr(422, {
        detail: [{ field: 'dc1.row1.leave_from', message: 'Date is in the past' }],
      })
    )
    expect(failure.fields.leave_from).toBe('Date is in the past')
    // The full path survives so a screen can point at the exact row.
    expect(failure.raw[0].field).toBe('dc1.row1.leave_from')
  })

  it('surfaces a rule message that names no visible field', () => {
    const failure = toSubmitError(
      axiosErr(422, { detail: [{ field: 'dupchk', message: 'Leave already applied.' }] })
    )
    expect(failure.message).toBe('Leave already applied.')
  })

  it('reports a 5xx verbatim rather than guessing a cause', () => {
    const failure = toSubmitError(axiosErr(500, 'boom'))
    expect(failure.message).toContain('500')
    expect(failure.message).toContain('boom')
  })
})
