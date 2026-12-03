import api from './api'
import { ENDPOINTS } from './endpoints'
import type {
  HealthResponse,
  ReadinessResponse,
  RmqReadinessResponse,
} from '../types/health'

// Health APIs (reference Chapter 8). These live at the domain ROOT, outside the
// `/api` prefix baked into the Axios baseURL, so we override baseURL to strip a
// trailing `/api` segment for these calls only.
const rootBaseURL = (): string =>
  (api.defaults.baseURL || '').replace(/\/api\/?$/, '')

export const healthService = {
  // §8.1 — liveness check. Authentication not required.
  health: async (): Promise<HealthResponse> => {
    const { data } = await api.get<HealthResponse>(ENDPOINTS.health.health, {
      baseURL: rootBaseURL(),
    })
    return data
  },

  // §8.2 — database connectivity / readiness. Authentication required.
  ready: async (): Promise<ReadinessResponse> => {
    const { data } = await api.get<ReadinessResponse>(ENDPOINTS.health.ready, {
      baseURL: rootBaseURL(),
    })
    return data
  },

  // §8.3 — RabbitMQ connectivity. Authentication required.
  readyRmq: async (): Promise<RmqReadinessResponse> => {
    const { data } = await api.get<RmqReadinessResponse>(
      ENDPOINTS.health.readyRmq,
      { baseURL: rootBaseURL() }
    )
    return data
  },
}
