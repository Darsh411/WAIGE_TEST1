import api from './api'
import { ENDPOINTS } from './endpoints'
import type { JobResponse } from '../types/jobs'

// Job APIs (reference Chapter 9). Available only when asynchronous processing
// (RabbitMQ) is enabled on the backend. Both endpoints return a bare object.

export const jobsService = {
  // §9.1 — poll the status of an asynchronous job.
  status: async (jobId: string): Promise<JobResponse> => {
    const { data } = await api.get<JobResponse>(ENDPOINTS.jobs.status(jobId))
    return data
  },

  // §9.2 — queue a payslip PDF generation job for the authenticated employee.
  queuePayslipPdf: async (employeeId: string): Promise<JobResponse> => {
    const { data } = await api.post<JobResponse>(
      ENDPOINTS.jobs.queuePayslipPdf(employeeId)
    )
    return data
  },
}
