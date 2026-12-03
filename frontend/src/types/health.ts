// Contracts for the Health APIs (reference Chapter 8). Served at the domain
// root, outside the `/api` prefix.

// §8.1 GET /health
export interface HealthResponse {
  status: 'UP' | string
}

// §8.2 GET /ready
export interface ReadinessResponse {
  status: 'READY' | 'NOT_READY' | string
}

// §8.3 GET /ready/rmq
export interface RmqReadinessResponse {
  status: 'READY' | 'NOT_READY' | 'DISABLED' | string
}
