import api from './api'
import { ENDPOINTS } from './endpoints'
import { unwrapMany } from './envelope'
import type { DataEnvelope } from '../types/api'
import type {
  AnalyticsPayInfoItem,
  AnalyticsPayInfoParams,
  CurrentCtcItem,
  CurrentCtcParams,
  FlexBreakupItem,
  FlexBreakupParams,
  ItComputationParams,
  ItComputationItem,
} from '../types/payroll'

// Payroll APIs (reference Chapter 7, plus the three read endpoints added after
// the manual). The three new ones go through unwrapMany rather than reading
// `data.data` directly: their envelope has not been confirmed, and a bare array
// or a single object would otherwise come back undefined.

export const payrollService = {
  // §7.1 — Income Tax computation for the authenticated employee.
  itComputation: async (
    params: ItComputationParams
  ): Promise<ItComputationItem[]> => {
    const { data } = await api.get<DataEnvelope<ItComputationItem>>(
      ENDPOINTS.payroll.itComputation,
      { params }
    )
    return data.data
  },

  /** Payroll analytics — pay info and pay periods for one employee. */
  analyticsPayInfo: async (
    params: AnalyticsPayInfoParams
  ): Promise<AnalyticsPayInfoItem[]> => {
    const { data } = await api.get<unknown>(
      ENDPOINTS.payroll.analyticsPayInfo,
      { params }
    )
    return unwrapMany<AnalyticsPayInfoItem>(data)
  },

  /**
   * Current CTC. Note this one takes `num_companyid` (numeric), not the
   * `char_companycode` string every other endpoint uses.
   */
  currentCtc: async (params: CurrentCtcParams): Promise<CurrentCtcItem[]> => {
    const { data } = await api.get<unknown>(ENDPOINTS.payroll.currentCtc, {
      params,
    })
    return unwrapMany<CurrentCtcItem>(data)
  },

  /** Flexible benefit and CTC breakup. Takes both company identifiers. */
  flexBreakup: async (
    params: FlexBreakupParams
  ): Promise<FlexBreakupItem[]> => {
    const { data } = await api.get<unknown>(ENDPOINTS.payroll.flexBreakup, {
      params,
    })
    return unwrapMany<FlexBreakupItem>(data)
  },
}
