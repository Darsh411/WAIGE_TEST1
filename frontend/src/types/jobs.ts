// Contracts for the Job APIs (reference Chapter 9). Available only when
// asynchronous processing (RabbitMQ) is enabled on the backend.

export type JobStatus = 'queued' | 'processing' | 'completed' | 'failed' | string

// §9.1 Job Status — GET /jobs/{job_id}
// §9.2 Queue PDF Generation — POST /jobs/test-pdf/{employee_id}
// Both return the same bare object.
export interface JobResponse {
  job_id: string
  status: JobStatus
}
