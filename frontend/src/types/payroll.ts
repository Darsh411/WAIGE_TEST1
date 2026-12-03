// Contracts for the Payroll APIs (reference Chapter 7).

import type { ApiNumber } from './employee'

// §7.1 IT Computation — GET /payroll/it-computation
export interface ItComputationParams {
  char_employeeid: string
  reqmonthyear_payperiod: string
  reqyearyear_finanacialyearcode: string
}

export interface ItComputationItem {
  // Identity and payroll classification
  stype: string
  empid: string
  empname: string
  costcenter: string
  panno: string
  aadharpanlink: string
  branchname: string
  paycat: string
  taxcategory: string
  taxcalculation: string
  dectype: string
  pfoption: string
  pfcatcode: string
  ptoption: string
  esioption: string
  payperiod: string
  finyrcode: string

  // Income, exemptions and deductions
  gross_total_income: ApiNumber
  total_10_17_excemption: ApiNumber
  standard_deduction: ApiNumber
  total_tax_on_employeement: ApiNumber
  total_housing_excemption: ApiNumber
  total_vi_a_exemption: ApiNumber
  taxable_income: ApiNumber

  // Tax computation
  tax_on_income: ApiNumber
  section_87_relief: ApiNumber
  tax_on_income_less_87_relief: ApiNumber
  surcharge: ApiNumber
  education_cess: ApiNumber
  sur_marginal_relief_89: ApiNumber
  total_tax: ApiNumber

  // Tax paid and balance
  tax_paid: ApiNumber
  prev_emp_tax_paid: ApiNumber
  outside_tax_paid: ApiNumber
  balance_tax: ApiNumber
  month_tax: ApiNumber
  onetime_taxable: ApiNumber
  onetime_tax: ApiNumber

  // Bookkeeping — sent by the API, not shown in the table
  monthseq: ApiNumber
  type: string
  filename: string
  ifilename: string
  recordid: ApiNumber
  download_itcomp: string
  download_payslip: string
}

// ─────────────────────────────────────────────────────────────────────────────
// Payroll read APIs added after the v2.0 manual.
//
// The request parameters below are exactly as specified. The RESPONSE shapes
// were not supplied with them, so each item type carries an index signature and
// the field names are a best guess — screens read them through the candidate-
// list helpers in utils/apiFields.ts rather than by fixed key, so a different
// spelling costs one entry in a list instead of a rewrite. Replace the guesses
// with the real fields once a sample response lands.
// ─────────────────────────────────────────────────────────────────────────────

/** GET /payroll/analytics/pay-info-details */
export interface AnalyticsPayInfoParams {
  char_companycode: string
  num_employeemainid: number
}

/** One analytics row — pay period plus its figures. Shape unconfirmed. */
export interface AnalyticsPayInfoItem {
  payperiod?: string
  reqmonthyear_payperiod?: string
  gross?: ApiNumber
  net?: ApiNumber
  deductions?: ApiNumber
  [key: string]: unknown
}

/** GET /payroll/current-ctc */
export interface CurrentCtcParams {
  num_companyid: number
  num_branchid: number
  /** e.g. '2025-2026'. */
  financial_year: string
  /** e.g. 'July 2025'. */
  reqmonthyear_payperiod: string
  num_employeemainid: number
}

/** One CTC pay element. Shape unconfirmed. */
export interface CurrentCtcItem {
  pay_element_type?: string
  pay_element_description?: string
  annual_amount?: ApiNumber
  monthly_amount?: ApiNumber
  effective_date?: string
  current_annual_ctc?: ApiNumber
  monthly_fixed_compensation?: ApiNumber
  [key: string]: unknown
}

/** GET /payroll/flex-breakup */
export interface FlexBreakupParams {
  char_companycode: string
  num_companyid: number
  num_branchid: number
  financial_year: string
  reqmonthyear_payperiod: string
  num_employeemainid: number
}

/** One flexi/CTC breakup row. Shape unconfirmed. */
export interface FlexBreakupItem {
  pay_element?: string
  pay_components?: string
  effective_date?: string
  amount_per_month?: ApiNumber
  total_payable?: ApiNumber
  lop?: ApiNumber
  paid_till_date?: ApiNumber
  balance_payable?: ApiNumber
  [key: string]: unknown
}
