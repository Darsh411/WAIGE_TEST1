import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest'

vi.mock('./api', () => ({
  default: { get: vi.fn(), post: vi.fn() },
}))

import { jobsService } from './jobs.service'
import api from './api'
import { ENDPOINTS } from './endpoints'

const get = api.get as Mock
const post = api.post as Mock

// Both job endpoints return a bare object (not enveloped), so the service should
// return response.data verbatim.

describe('jobsService.status (§9.1)', () => {
  beforeEach(() => vi.clearAllMocks())

  it('GETs the job path and returns the bare status object', async () => {
    const job = { job_id: 'job-42', status: 'processing' }
    get.mockResolvedValue({ data: job })

    const result = await jobsService.status('job-42')

    expect(get).toHaveBeenCalledWith(ENDPOINTS.jobs.status('job-42'))
    expect(result).toEqual(job)
  })

  it('propagates errors', async () => {
    get.mockRejectedValue(new Error('404'))
    await expect(jobsService.status('nope')).rejects.toThrow('404')
  })
})

describe('jobsService.queuePayslipPdf (§9.2)', () => {
  beforeEach(() => vi.clearAllMocks())

  it('POSTs to the queue path and returns the bare job object', async () => {
    const job = { job_id: 'job-99', status: 'queued' }
    post.mockResolvedValue({ data: job })

    const result = await jobsService.queuePayslipPdf('EMP001')

    expect(post).toHaveBeenCalledWith(ENDPOINTS.jobs.queuePayslipPdf('EMP001'))
    expect(result).toEqual(job)
  })
})
