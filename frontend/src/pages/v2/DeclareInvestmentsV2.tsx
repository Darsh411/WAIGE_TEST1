import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import PageHeader from '../../components/PageHeader'
import AppIcon, { type AppIconName } from '../../components/AppIcon'
import DeclarationBlock from '../../components/DeclarationBlock'
import '../../styles/v2-shared.css'
import { PopoverDateField } from '../../components/form'
import { useEmployee } from '../../context/employee-context'
import { useApiResource } from '../../hooks/useApiResource'
import { employeeService } from '../../services/employee.service'
import type { DeclareTaxResponse, DeclareTaxSection } from '../../types/employee'
import { FORMS, formsService, toSubmitError } from '../../services/forms.service'
import type { FormParams, FormRow, FormSubmitError } from '../../types/forms'
import './DeclareInvestmentsV2.css'

/* ═══════════════════════════════════════════
   Static data
   ═══════════════════════════════════════════ */

/* The particular labels below are the exact strings the payroll system
   accepts; /execute rejects the row outright ("... is not a valid
   Particulars.") on any other spelling, so they are transcribed verbatim
   from the struct and must not be reworded for display. */

const SECTION_80C = [
  { particular: 'Contribution to Pension Fund', maxLimit: '1,50,000' },
  { particular: 'New Pension Scheme - Employee Contribution', maxLimit: '1,50,000' },
  { particular: '80CCD - Atal Pension Yojana - Employee Contribution', maxLimit: '1,50,000' },
  { particular: '80CCD - NPS Tier 1 - Employee Contribution', maxLimit: '1,50,000' },
  { particular: 'Additional NPS - Employee Contribution', maxLimit: '1,50,000' },
  { particular: '80CCD1B - Atal Pension Yojana - Employee Contribution', maxLimit: '50,000' },
  { particular: '80CCD1B - Additional NPS Tier 1 - Employee Contribution', maxLimit: '50,000' },
  { particular: 'Senior Citizen Savings Scheme', maxLimit: '1,50,000' },
  { particular: '5 Year Time Deposit in Post Office', maxLimit: '1,50,000' },
  { particular: '5 Year Deposit under Senior Citizen Saving Scheme', maxLimit: '1,50,000' },
  { particular: 'Provident Fund', maxLimit: '1,50,000' },
  { particular: 'Housing Loan - Principal Re-payment', maxLimit: '1,50,000' },
  { particular: 'Infrastructure Bonds', maxLimit: '1,50,000' },
  { particular: 'Mutual Funds', maxLimit: '1,50,000' },
  { particular: 'National Savings Certificate', maxLimit: '1,50,000' },
  { particular: 'Public Provident Fund', maxLimit: '1,50,000' },
  { particular: 'SSC', maxLimit: '1,50,000' },
  { particular: 'Voluntary Provident Fund', maxLimit: '1,50,000' },
  { particular: 'Loss on House Property - Self Occupied', maxLimit: '2,00,000' },
  { particular: 'Cumulative Term Deposits', maxLimit: '1,50,000' },
  { particular: 'Unit Linked Insurance Plan', maxLimit: '1,50,000' },
  { particular: 'NSC interest deduction (U/s 80C)', maxLimit: '1,50,000' },
  { particular: 'Equity Linked Savings Scheme', maxLimit: '1,50,000' },
  { particular: 'Life Insurance Premium', maxLimit: '1,50,000' },
  { particular: 'Other Investments', maxLimit: '1,50,000' },
  { particular: 'Mutual Fund Pension', maxLimit: '1,50,000' },
  { particular: 'NSS', maxLimit: '1,50,000' },
  { particular: 'NSS Interest', maxLimit: '1,50,000' },
  { particular: 'Voluntary PF 1', maxLimit: '1,50,000' },
  { particular: 'Voluntary PF Input', maxLimit: '1,50,000' },
  { particular: 'Loss on House Property - Let Out', maxLimit: '2,00,000' },
  { particular: 'Children Education Tuition fees', maxLimit: '1,50,000' },
  { particular: 'Fixed Deposit Scheme (Block Period of 5 yrs)', maxLimit: '1,50,000' },
  { particular: 'Sukanya Samriddhi Account Deposit Scheme', maxLimit: '1,50,000' },
  { particular: 'Interest from Savings A/c / Interest from Deposits', maxLimit: '10,000' },
  { particular: 'NSC interest income', maxLimit: '1,50,000' },
  { particular: 'Housing property income', maxLimit: undefined },
  { particular: 'Income on Provident Fund', maxLimit: undefined },
]

/* 'New Pension Scheme - Employer Contribution' and 'Provision (ii) TO
   Section 17(2)' appear in the struct's own response but are rejected as
   input ("is not a valid Particulars.") — the employer contributes one and
   the server computes the other, so neither is employee-declarable. */
const SECTION_OTHER = [
  { particular: 'Medical Insurance for Parents', maxLimit: '50,000' },
  { particular: '   Medical Insurance for Parents (<60yrs) - With Insurance', maxLimit: '25,000' },
  { particular: '   Medical Insurance for Parents (>=60yrs) - With Insurance', maxLimit: '50,000' },
  { particular: '   Medical Insurance for Parents (>=60yrs) - Without Insurance', maxLimit: '50,000' },
  { particular: 'Medical Insurance - Self / Spouse / Children', maxLimit: '25,000' },
  { particular: '   Medical Insurance - Self / Spouse / Children (<60 yrs) - With Insurance', maxLimit: '25,000' },
  { particular: '   Medical Insurance - Self / Spouse / Children (>=60 yrs) - With Insurance', maxLimit: '50,000' },
  { particular: '   Medical Insurance - Self / Spouse / Children (>=60 yrs) - Without Insurance', maxLimit: '50,000' },
  { particular: 'Donation to Political Party  80GG', maxLimit: 'No Limit' },
  { particular: '   Donation to Political Party', maxLimit: 'No Limit' },
  { particular: '80U-Permanent Physical Disability- Including blindness     ', maxLimit: '1,25,000' },
  { particular: '   80U-Permanent Physical Disability Disability is >= 40% & <80%', maxLimit: '75,000' },
  { particular: '   80U-Permanent Physical Disability Disability is >= 80%', maxLimit: '1,25,000' },
  { particular: '80DD-Physically Handicapped - Dependent', maxLimit: '1,25,000' },
  { particular: '   80DD-Permanent Physical Disability Disability is >= 40% & <80%', maxLimit: '75,000' },
  { particular: '   80DD-Permanent Physical Disability Disability is >= 80%', maxLimit: '1,25,000' },
  { particular: 'Long Term Infrastructure Bond', maxLimit: '20,000' },
  { particular: 'Interest on Educational Loan', maxLimit: 'No Limit' },
  { particular: 'Additional Housing Loan Interest Benefit', maxLimit: '50,000' },
  { particular: 'Addn Housing Loan Interest Benefit ', maxLimit: '1,50,000' },
  { particular: 'Elec Vehicle Loan Interest Benefit', maxLimit: '1,50,000' },
  { particular: 'Donations', maxLimit: 'No Limit' },
  { particular: 'Deduction in respect of rent U/s 80GG', maxLimit: '60,000' },
  { particular: 'Donations for scientific research & rural devp', maxLimit: 'No Limit' },
  { particular: 'Interest on deposits in savings account', maxLimit: '10,000' },
  { particular: 'Interest on deposits in savings account-SC', maxLimit: '50,000' },
  { particular: 'Medical Treatment for Specific Disease', maxLimit: '40,000' },
  { particular: 'Section 80 DDB benefit for senior citizen', maxLimit: '1,00,000' },
  { particular: 'Section 80 DDB benefit for Very Senior Citizen', maxLimit: '1,00,000' },
]

const INCOME_SOURCES = [
  { particular: 'Income From Other Sources', maxLimit: undefined },
  { particular: 'NSC Interest', maxLimit: undefined },
  { particular: 'Income From House Property', maxLimit: undefined },
  { particular: 'Interest On PF Account', maxLimit: undefined },
  { particular: 'Interest On Deposit On Savings Bank Account', maxLimit: undefined },
]

const TAX_CALCULATOR = [
  { particular: 'Gross Salary', newRegime: 2123352, oldRegime: 2123352 },
  { particular: 'Less: Section 10 Exemptions', newRegime: 0, oldRegime: 0 },
  { particular: 'Net Salary', newRegime: 2123352, oldRegime: 2123352 },
  { particular: 'Less: Deduction U/s 16 (Standard Deduction, Prof.Tax)', newRegime: 75000, oldRegime: 52400 },
  { particular: 'Net Taxable Salary', newRegime: 2048352, oldRegime: 2070952 },
  { particular: 'Less: Loss On House Property', newRegime: 0, oldRegime: 0 },
  { particular: 'Add: Other Income/Income from House on Property', newRegime: 0, oldRegime: 0 },
  { particular: 'Gross Total Income', newRegime: 2048352, oldRegime: 2070952 },
  { particular: 'Less: Deduction Under Chapter VI A', newRegime: 0, oldRegime: 21600 },
  { particular: 'Taxable Income (Rounded)', newRegime: 2048360, oldRegime: 2049360 },
  { particular: 'Tax Payable on Total Income', newRegime: 212090, oldRegime: 427308 },
  { particular: 'Less: Section 87A', newRegime: 0, oldRegime: 0 },
  { particular: 'Net Tax Payable after Section 87A relief', newRegime: 212090, oldRegime: 427308 },
  { particular: 'Add: Surcharge', newRegime: 0, oldRegime: 0 },
  { particular: 'Add: Cess', newRegime: 8484, oldRegime: 17092 },
  { particular: 'Total Tax Payable', newRegime: 220574, oldRegime: 444400 },
]

type CategoryKey =
  | 'rent'
  | '80c'
  | 'other'
  | 'income'
  | 'selfProp'
  | 'letProp'
  | 'prevEmp'
  | 'taxCalc'

interface BentoCategory {
  key: CategoryKey
  icon: AppIconName
  title: string
  description: string
}

const CATEGORIES: BentoCategory[] = [
  { key: 'rent',     icon: 'home',            title: 'Rent Payment',        description: 'HRA rent receipts' },
  { key: '80c',      icon: 'clipboard-list',  title: 'Section 80C',         description: '15 deduction items' },
  { key: 'other',    icon: 'file',            title: 'Other Sections',      description: '16 deduction items' },
  { key: 'income',   icon: 'wallet',          title: 'Income Sources',      description: '3 income items' },
  { key: 'selfProp', icon: 'house',           title: 'Self Property',       description: 'Self occupied property' },
  { key: 'letProp',  icon: 'building',        title: 'Let Property',        description: 'Let out property' },
  { key: 'prevEmp',  icon: 'briefcase',       title: 'Previous Employment', description: 'Prior employer details' },
  { key: 'taxCalc',  icon: 'scale',           title: 'Tax Calculator',      description: 'Compare regime taxes' },
]

interface RentRow {
  id: string
  fromDate: string
  toDate: string
  isMetro: string
  amount: number
  landlordPan: string
  landlordName: string
  /* /execute rejects a declared rent row unless all four are non-empty. */
  propertyAddr: string
  state: string
  city: string
  landlordAddr: string
}

const blankRent = (): RentRow => ({
  id: String(Date.now()) + Math.random().toString(36).slice(2, 6),
  fromDate: '',
  toDate: '',
  isMetro: '',
  amount: 0,
  landlordPan: '',
  landlordName: '',
  propertyAddr: '',
  state: '',
  city: '',
  landlordAddr: '',
})

interface SelfPropertyForm {
  lenderName: string
  lenderPan: string
  interestAmount: number
}

interface LetPropertyForm {
  grossRentAnnual: number
  municipalTaxesPaid: number
  unrealizedRent: number
  interestOnHousingLoan: number
}

interface PrevEmploymentForm {
  employerName: string
  income: number
  tds: number
  providentFund: number
}

const fmt = (n: number) =>
  n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

const DECLARATION_TEXT =
  'All the information provided are true and complete and I hereby solemnly declare to take responsibility of these details.'

/* ─── /declare-tax normalizers ───
 * The endpoint returns section-grouped particulars. We keep the mocked
 * SECTION_* arrays as a fallback for offline dev, but when the API responds
 * we (a) replace the particular list per section with what the backend sent,
 * and (b) prefill the declared amounts so returning users see their prior
 * entries. Section matching is case- and separator-insensitive against a few
 * candidate keys, since the response shape is not fully finalised. */

const norm = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]/g, '')

/** Extract the section name/code as best we can from the response shape. */
const sectionKey = (s: DeclareTaxSection): string =>
  norm(String(s.section_code ?? s.name ?? s.section_name ?? s.title ?? ''))

/** True when this section header refers to Section 80C. */
const is80cSection = (s: DeclareTaxSection): boolean =>
  /(^|\D)80c($|\D)/.test(sectionKey(s))

/** True when this section header refers to the Other Deductions block
 *  (80CCC/80D/80DD/80DDB/80E/80G/80TTA/80U). */
const isOtherSection = (s: DeclareTaxSection): boolean => {
  const k = sectionKey(s)
  if (is80cSection(s)) return false
  return /(other|80ccc|80d|80e|80g|80tta|80u|deduction)/.test(k)
}

/** True when this section header refers to Income Sources. */
const isIncomeSection = (s: DeclareTaxSection): boolean =>
  /(income|otherincome|houseproperty)/.test(sectionKey(s))

/** Match a mock particular ('Life Insurance Premium') against an API
 *  particular ('Life Insurance Premium (LIC)') so we can seed the amount
 *  field even if the two labels aren't byte-identical. */
const particularMatches = (mockLabel: string, apiLabel: string): boolean => {
  const a = norm(mockLabel)
  const b = norm(apiLabel)
  return a === b || a.includes(b) || b.includes(a)
}

/* ─── /v1/execute payload ───────────────────────────────────────────────
 *
 * Struct `taxiv`. Every particular is sent on every submit, declared or not —
 * the API replaces the whole declaration rather than merging, so omitting a
 * zero row would delete an amount the employee had entered earlier.
 * Amounts are fixed to 2dp because the API stores them as strings. */

const money = (v: string | number | undefined): string => {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? ''))
  return Number.isFinite(n) ? n.toFixed(2) : '0.00'
}

/** One DC of `{ particular, amount }` rows, keyed row1..rowN. */
const amountRows = (
  items: readonly { particular: string }[],
  amounts: Record<number, string>,
  particularKey: string,
  amountKey: string
): Record<string, FormRow> =>
  Object.fromEntries(
    items.map((item, i) => [
      `row${i + 1}`,
      { [particularKey]: item.particular, [amountKey]: money(amounts[i]) },
    ])
  )

interface PrefilledAmounts {
  amounts80c: Record<number, string>
  amountsOther: Record<number, string>
  amountsIncome: Record<number, string>
}

/** Walk the API response and produce initial amount maps keyed by the index
 *  of the matching mock particular. Missing matches are simply skipped. */
const prefillFromApi = (
  tax: DeclareTaxResponse | null,
): PrefilledAmounts => {
  const out: PrefilledAmounts = {
    amounts80c: {},
    amountsOther: {},
    amountsIncome: {},
  }
  if (!tax?.sections) return out
  const readAmount = (v: unknown): string => {
    if (v === null || v === undefined) return ''
    const n = typeof v === 'number' ? v : parseFloat(String(v))
    return Number.isFinite(n) && n > 0 ? String(n) : ''
  }
  for (const section of tax.sections) {
    const rows = section.particulars ?? section.items ?? []
    let target: PrefilledAmounts[keyof PrefilledAmounts] | null = null
    let mockList: readonly { particular: string }[] = []
    if (is80cSection(section)) {
      target = out.amounts80c
      mockList = SECTION_80C
    } else if (isOtherSection(section)) {
      target = out.amountsOther
      mockList = SECTION_OTHER
    } else if (isIncomeSection(section)) {
      target = out.amountsIncome
      mockList = INCOME_SOURCES
    }
    if (!target) continue
    for (const row of rows) {
      const label = String(row.name ?? row.particular ?? '')
      if (!label) continue
      const idx = mockList.findIndex((m) => particularMatches(m.particular, label))
      if (idx === -1) continue
      const amount = readAmount(row.declared_amount ?? row.amount)
      if (amount) target[idx] = amount
    }
  }
  return out
}

/* ═══════════════════════════════════════════
   Component
   ═══════════════════════════════════════════ */

export default function DeclareInvestmentsV2() {
  const navigate = useNavigate()
  const {
    companyCode,
    companyId,
    branchId,
    employeeMainId,
    financialYear,
    payPeriod,
  } = useEmployee()
  const [openModal, setOpenModal] = useState<CategoryKey | null>(null)
  const [agreed, setAgreed] = useState(false)
  const [regime, setRegime] = useState<'old' | 'new'>('new')
  /* Set from the POST response after a successful save, so a second submit
     in the same session updates that record instead of inserting a twin. */
  const [savedRecordId, setSavedRecordId] = useState<string | null>(null)
  // Tax & investment declarations — GET /employees/declare-tax. All six
  // scope params must be resolved before firing, hence the enabled flag.
  const declareTaxReady =
    Boolean(companyCode) &&
    companyId !== null &&
    branchId !== null &&
    employeeMainId !== null &&
    Boolean(financialYear) &&
    Boolean(payPeriod)
  const { data: taxDecl } = useApiResource<DeclareTaxResponse | null>(
    () =>
      employeeService.declareTax({
        char_companycode: companyCode as string,
        num_companyid: companyId as number,
        num_branchid: branchId as number,
        pfinancial_year: financialYear as string,
        ppayperiod: payPeriod as string,
        num_employeemainid: employeeMainId as number,
      }),
    [companyCode, companyId, branchId, employeeMainId, financialYear, payPeriod],
    declareTaxReady,
  )

  /* Rent */
  const [rentRows, setRentRows] = useState<RentRow[]>([blankRent()])
  const addRentRow = () => setRentRows((prev) => [...prev, blankRent()])
  const updateRent = (id: string, field: keyof RentRow, value: string | number) =>
    setRentRows((prev) => prev.map((r) => (r.id === id ? { ...r, [field]: value } : r)))
  const removeRentRow = (id: string) => {
    if (rentRows.length <= 1) return
    setRentRows((prev) => prev.filter((r) => r.id !== id))
  }

  /* Section 80C */
  const [amounts80c, setAmounts80c] = useState<Record<number, string>>({})
  const update80c = (i: number, val: string) =>
    setAmounts80c((prev) => ({ ...prev, [i]: val }))

  /* Other Sections */
  const [amountsOther, setAmountsOther] = useState<Record<number, string>>({})
  const updateOther = (i: number, val: string) =>
    setAmountsOther((prev) => ({ ...prev, [i]: val }))

  /* Income Sources */
  const [amountsIncome, setAmountsIncome] = useState<Record<number, string>>({})
  const updateIncome = (i: number, val: string) =>
    setAmountsIncome((prev) => ({ ...prev, [i]: val }))

  // Seed the three amount maps from /declare-tax exactly once per response —
  // only merges keys the user hasn't already touched, so an edit-in-progress
  // is never clobbered by a late fetch. Rerunning on `taxDecl` covers the
  // reload → re-prefill case when the pay period changes.
  useEffect(() => {
    if (!taxDecl) return
    const seed = prefillFromApi(taxDecl)
    setAmounts80c((prev) => ({ ...seed.amounts80c, ...prev }))
    setAmountsOther((prev) => ({ ...seed.amountsOther, ...prev }))
    setAmountsIncome((prev) => ({ ...seed.amountsIncome, ...prev }))
  }, [taxDecl])

  /* Self Property */
  const [selfProp, setSelfProp] = useState<SelfPropertyForm>({
    lenderName: '',
    lenderPan: '',
    interestAmount: 0,
  })

  /* Let Property */
  const [letProp, setLetProp] = useState<LetPropertyForm>({
    grossRentAnnual: 0,
    municipalTaxesPaid: 0,
    unrealizedRent: 0,
    interestOnHousingLoan: 0,
  })

  /* Previous Employment */
  const [prevEmp, setPrevEmp] = useState<PrevEmploymentForm>({
    employerName: '',
    income: 0,
    tds: 0,
    providentFund: 0,
  })

  /* Totals */
  const sumAmounts = (map: Record<number, string>) =>
    Object.values(map).reduce((s, v) => s + (parseFloat(v) || 0), 0)

  const totalDeductions =
    sumAmounts(amounts80c) +
    sumAmounts(amountsOther) +
    sumAmounts(amountsIncome) +
    selfProp.interestAmount +
    letProp.interestOnHousingLoan +
    rentRows.reduce((s, r) => s + r.amount, 0)

  const countFilled = (map: Record<number, string>) =>
    Object.values(map).filter((v) => parseFloat(v) > 0).length

  /* ─── Submit — POST /v1/execute, struct `taxiv` ───
   *
   * The API replaces the declaration wholesale, so every container it defines
   * is sent on every submit — including the ones this screen does not collect
   * yet (dc7 self-property, dc8 let-out, dc9 previous employment, dc10), which
   * go as a single empty row. Omitting a container drops whatever the employee
   * had stored in it. */
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<FormSubmitError | null>(null)
  const [submitted, setSubmitted] = useState<string | null>(null)

  const buildParams = (): FormParams => {
    // Only rent rows the employee actually filled in; an untouched blank row
    // would otherwise be stored as a real (empty) declaration.
    const rents = rentRows.filter((r) => r.amount > 0 || r.landlordName.trim())

    return {
      dc1: { row1: { school_childern_cnt: '', hostel_children_cnt: '' } },
      dc2: rents.length
        ? Object.fromEntries(
            rents.map((r, i) => [
              `row${i + 1}`,
              {
                fromdt: r.fromDate,
                todt: r.toDate,
                rentpermonth: money(r.amount),
                mode_of_pay: 'Bank',
                property_addr: r.propertyAddr.trim(),
                state: r.state.trim(),
                city: r.city.trim(),
                landlord_name: r.landlordName.trim(),
                landlord_pan: r.landlordPan.trim(),
                landlord_addr: r.landlordAddr.trim(),
              },
            ])
          )
        : { row1: {
            fromdt: '', todt: '', rentpermonth: '', mode_of_pay: '',
            property_addr: '', state: '', city: '',
            landlord_name: '', landlord_pan: '', landlord_addr: '',
          } },
      dc4: amountRows(SECTION_80C, amounts80c, 'particulars_80c', 'actamt_80c'),
      dc5: amountRows(SECTION_OTHER, amountsOther, 'particulars_80ccd', 'actamt_80ccd'),
      dc6: amountRows(INCOME_SOURCES, amountsIncome, 'particulars_inc', 'actamt_inc'),
      /* The remaining containers carry only the fields this screen collects;
         the rest stay empty so the API keeps the container rather than
         treating a missing one as a deletion. */
      dc7: { row1: {
        first_res_property: '', actamt_sopintamt: money(selfProp.interestAmount),
        sop_address: '', sop_doa: '', sop_city: '', sop_loan_sandt: '',
        sop_loan_amt: '', sop_house_actamt: '',
        sop_lender_name: selfProp.lenderName.trim(), sop_lender_addr: '',
        sop_lender_pan: selfProp.lenderPan.trim(),
      } },
      dc8: { row1: {
        lop_property_addr: '', lop_date_ofocp: '',
        actamt_lop_rent_rcvd: money(letProp.grossRentAnnual),
        lop_muncipal_tax: money(letProp.municipalTaxesPaid),
        lop_intrest_paid: money(letProp.interestOnHousingLoan),
        lop_lender_name: '',
        lop_carry_forward_amt: money(letProp.unrealizedRent),
        lop_lender_addr: '', lop_lender_pan: '',
      } },
      /* Sent as an all-blank row, exactly as the documented body does.
         `actamt_income_tax` is a computed cell on the server's
         `prv_emp_details` grid — posting a value into it fails the screen
         with "fields wait on values nothing produces", so this screen's
         previous-employment inputs (prevEmp) are deliberately not mapped
         here. Wiring them up needs the grid's real input cells from the
         payroll team. */
      dc9: { row1: {
        ped_compname: '', ped_comp_pan: '', ped_comp_tan: '', ped_fromdt: '',
        ped_todt: '', ped_exemptn_x: '', ped_pf: '', ped_pt: '', ped_vpf: '',
        actamt_income_tax: '',
      } },
      dc10: { row1: { dummy2: '' } },
    }
  }

  /* The primary key of the declaration already stored for this period. The
     GET is loosely typed and the field's name is not documented, so any
     top-level key that looks like a record id is accepted — whichever the
     payroll system actually uses. '0' means "nothing stored yet". */
  const existingRecordId = (() => {
    if (!taxDecl) return null
    const isId = (k: string) =>
      /^(record\s*_?id|recordno|doc\s*_?no|docid|id|slno|sl_no|txn_?id|taxivid|pkid|primary\s*_?key)$/i.test(
        k.replace(/\s+/g, '')
      )
    /* The id may sit at the top level or inside a nested row, so the whole
       response is walked rather than just its first level. */
    const walk = (node: unknown, depth = 0): string | null => {
      if (node == null || depth > 4) return null
      if (Array.isArray(node)) {
        for (const item of node) {
          const found = walk(item, depth + 1)
          if (found) return found
        }
        return null
      }
      if (typeof node !== 'object') return null
      for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
        if (isId(key) && value != null && typeof value !== 'object') {
          const s = String(value).trim()
          if (s && s !== '0') return s
        }
      }
      for (const value of Object.values(node as Record<string, unknown>)) {
        const found = walk(value, depth + 1)
        if (found) return found
      }
      return null
    }
    const found = walk(taxDecl)
    if (import.meta.env.DEV) {
      console.log('[declare-tax] recordid resolved to:', found, '| response:', taxDecl)
    }
    return found
  })()

  const handleSubmit = async () => {
    setSubmitError(null)
    setSubmitted(null)
    setSubmitting(true)
    try {
      /* A declaration already on file must be updated, not inserted again —
         `recordid: '0'` asks for a new record and the API answers "Duplicate
         Values are not allowed in Duplicate Record". The id is whatever the
         save returned, falling back to the one the GET carries. */
      const recordid = savedRecordId || existingRecordId || undefined
      const res = await formsService.execute(
        FORMS.declareTax,
        buildParams(),
        recordid ? { recordid } : {}
      )
      const savedId = res.id != null ? String(res.id) : null
      if (savedId && savedId !== '0') setSavedRecordId(savedId)
      setSubmitted(res.docno ?? savedId ?? 'Saved')
      // Back to the listing, but only once the declaration is actually stored.
      // This used to navigate unconditionally, discarding the form.
      navigate('/payroll/investment-declarations')
    } catch (err) {
      const failure = toSubmitError(err)
      /* "Duplicate Record" means a declaration for this period is already
         stored and this submit tried to insert a second one. It is not a
         problem with anything on the form, so say what it actually is
         rather than leaving the server's wording to be read as a field
         error. */
      const isDuplicateRecord = failure.raw.some(
        (e) => e.field === 'duplicatechk' || /duplicate record/i.test(e.message)
      )
      setSubmitError(
        isDuplicateRecord
          ? {
              ...failure,
              message:
                'A declaration is already saved for this period. Reopen it from Investment Declarations to edit it — submitting here would create a second one.',
            }
          : failure
      )
    } finally {
      setSubmitting(false)
    }
  }

  const sectionsFilled = [
    rentRows.some((r) => r.amount > 0),
    countFilled(amounts80c) > 0,
    countFilled(amountsOther) > 0,
    countFilled(amountsIncome) > 0,
    selfProp.interestAmount > 0,
    letProp.grossRentAnnual > 0 || letProp.interestOnHousingLoan > 0,
    prevEmp.income > 0,
    false,
  ].filter(Boolean).length

  const sectionAmount = (key: CategoryKey): number => {
    switch (key) {
      case 'rent': return rentRows.reduce((s, r) => s + r.amount, 0)
      case '80c': return sumAmounts(amounts80c)
      case 'other': return sumAmounts(amountsOther)
      case 'income': return sumAmounts(amountsIncome)
      case 'selfProp': return selfProp.interestAmount
      case 'letProp': return letProp.interestOnHousingLoan
      case 'prevEmp': return prevEmp.income
      case 'taxCalc': return 0
    }
  }

  const sectionItemCount = (key: CategoryKey): string => {
    switch (key) {
      case 'rent': return `${rentRows.length} entr${rentRows.length === 1 ? 'y' : 'ies'}`
      case '80c': return `${countFilled(amounts80c)} of ${SECTION_80C.length} filled`
      case 'other': return `${countFilled(amountsOther)} of ${SECTION_OTHER.length} filled`
      case 'income': return `${countFilled(amountsIncome)} of ${INCOME_SOURCES.length} filled`
      case 'selfProp': return selfProp.interestAmount > 0 ? '1 item filled' : 'Not filled'
      case 'letProp': return letProp.grossRentAnnual > 0 ? '1 item filled' : 'Not filled'
      case 'prevEmp': return prevEmp.employerName ? '1 item filled' : 'Not filled'
      case 'taxCalc': return `${TAX_CALCULATOR.length} line items`
    }
  }

  const sectionProgress = (key: CategoryKey): number => {
    switch (key) {
      case 'rent': return rentRows.some((r) => r.amount > 0) ? 100 : 0
      case '80c': return (countFilled(amounts80c) / SECTION_80C.length) * 100
      case 'other': return (countFilled(amountsOther) / SECTION_OTHER.length) * 100
      case 'income': return (countFilled(amountsIncome) / INCOME_SOURCES.length) * 100
      case 'selfProp': return selfProp.interestAmount > 0 ? 100 : 0
      case 'letProp': return (letProp.grossRentAnnual > 0 || letProp.interestOnHousingLoan > 0) ? 100 : 0
      case 'prevEmp': return prevEmp.employerName ? 100 : 0
      case 'taxCalc': return 100
    }
  }

  const closeModal = () => setOpenModal(null)

  return (
    <div className="page-enter wide-page">
      <PageHeader title="Declare Investments and Calculate Tax" />

      {/* ── Employee info strip ── */}
      <div className="v2-info-strip">
        <div className="v2-info-cell">
          <span className="v2-info-label">DOJ</span>
          <span className="v2-info-value">01/04/2025</span>
        </div>
        <div className="v2-info-cell">
          <span className="v2-info-label">PAN</span>
          <span className="v2-info-value">xxxxxx236C</span>
        </div>
        <div className="v2-info-cell">
          <span className="v2-info-label">DOB</span>
          <span className="v2-info-value">01/01/1994</span>
        </div>
        <div className="v2-info-cell">
          <span className="v2-info-label">Type</span>
          <span className="v2-info-value">DECLARED</span>
        </div>
      </div>

      {/* ── Hero stats row ── */}
      <div className="v2-hero">
        <div className="v2-hero-card">
          <div className="v2-hero-val v2-hero-val--violet">{fmt(totalDeductions)}</div>
          <div className="v2-hero-label">Total Deductions</div>
        </div>
        <div className="v2-hero-card v2-hero-card--mint">
          <div className="v2-hero-val">{sectionsFilled} of 8</div>
          <div className="v2-hero-label">Sections Filled</div>
        </div>
        <div className="v2-hero-card v2-hero-card--amber">
          <div className="v2-hero-val">{regime === 'old' ? 'Old' : 'New'}</div>
          <div className="v2-hero-label">Regime</div>
          <div className="div2-hero-regime">
            <button
              type="button"
              className={`div2-hero-regime-btn${regime === 'old' ? ' div2-hero-regime-btn--active' : ''}`}
              onClick={() => setRegime('old')}
              aria-pressed={regime === 'old'}
            >
              Old Regime
            </button>
            <button
              type="button"
              className={`div2-hero-regime-btn${regime === 'new' ? ' div2-hero-regime-btn--active' : ''}`}
              onClick={() => setRegime('new')}
              aria-pressed={regime === 'new'}
            >
              New Regime
            </button>
          </div>
        </div>
      </div>

      {/* ── Bento grid ── */}
      <div className="v2-bento">
        {CATEGORIES.map((cat) => (
          <div
            key={cat.key}
            className="v2-bento-card"
            onClick={() => setOpenModal(cat.key)}
          >
            <div className="v2-bento-top">
              <div className="v2-bento-icon"><AppIcon name={cat.icon} size={22} /></div>
              <span className="v2-bento-arrow">{'→'}</span>
            </div>
            <div className="v2-bento-title">{cat.title}</div>
            <div className="v2-bento-meta">{sectionItemCount(cat.key)}</div>
            <div className="v2-progress">
              <div
                className="v2-progress-fill v2-progress-fill--mint"
                style={{ width: `${sectionProgress(cat.key)}%` }}
              />
            </div>
            <div className="v2-bento-footer">
              <span className="v2-bento-amount">{fmt(sectionAmount(cat.key))}</span>
            </div>
          </div>
        ))}
      </div>

      {/* ── Modal overlays ── */}
      {openModal === 'rent' && (
        <ModalShell title="Rent Payment" subtitle="HRA rent receipts" onClose={closeModal} wide>
          <RentModalContent
            rows={rentRows}
            onAdd={addRentRow}
            onUpdate={updateRent}
            onRemove={removeRentRow}
          />
        </ModalShell>
      )}

      {openModal === '80c' && (
        <ModalShell title="Section 80C" subtitle="Maximum aggregate limit: 1,50,000" onClose={closeModal}>
          <DeductionModalContent
            items={SECTION_80C}
            amounts={amounts80c}
            onUpdate={update80c}
          />
        </ModalShell>
      )}

      {openModal === 'other' && (
        <ModalShell title="Other Sections" subtitle="80CCC to 80U deductions" onClose={closeModal}>
          <DeductionModalContent
            items={SECTION_OTHER}
            amounts={amountsOther}
            onUpdate={updateOther}
          />
        </ModalShell>
      )}

      {openModal === 'income' && (
        <ModalShell title="Income Sources" subtitle="Additional income declarations" onClose={closeModal}>
          <DeductionModalContent
            items={INCOME_SOURCES}
            amounts={amountsIncome}
            onUpdate={updateIncome}
          />
        </ModalShell>
      )}

      {openModal === 'selfProp' && (
        <ModalShell title="Self Occupied Property" subtitle="Housing loan interest details" onClose={closeModal}>
          <SelfPropertyModalContent form={selfProp} onChange={setSelfProp} />
        </ModalShell>
      )}

      {openModal === 'letProp' && (
        <ModalShell title="Let Out Property" subtitle="Rental income from property" onClose={closeModal}>
          <LetPropertyModalContent form={letProp} onChange={setLetProp} />
        </ModalShell>
      )}

      {openModal === 'prevEmp' && (
        <ModalShell title="Previous Employment" subtitle="Prior employer income details" onClose={closeModal}>
          <PrevEmploymentModalContent form={prevEmp} onChange={setPrevEmp} />
        </ModalShell>
      )}

      {openModal === 'taxCalc' && (
        <ModalShell title="Tax Calculator" subtitle="Comparison across regimes" onClose={closeModal} wide>
          <TaxCalcModalContent />
        </ModalShell>
      )}

      {/* ── Declaration ── */}
      <div className="v2-section div2-declaration">
        <div className="v2-section-head">
          <span className="g-card-label">Declaration</span>
        </div>
        {/* Submission feedback from POST /v1/execute. */}
        {submitError && (
          <p className="div2-submit-msg div2-submit-msg--error" role="alert">
            {submitError.message}
            {submitError.raw.length > 0 && (
              <span className="div2-submit-fields">
                {submitError.raw
                  .map((e) => `${e.field ? `${e.field}: ` : ''}${e.message}`)
                  .join(' · ')}
              </span>
            )}
          </p>
        )}
        {submitted && (
          <p className="div2-submit-msg div2-submit-msg--ok" role="status">
            Declaration saved — {submitted}
          </p>
        )}

        <DeclarationBlock
          text={DECLARATION_TEXT}
          agreed={agreed}
          onAgreeChange={setAgreed}
          onSubmit={handleSubmit}
          disabled={submitting}
        />
      </div>

      {/* No floating footer. Everything it carried was already on the page:
          the regime is chosen on the hero Regime card, Total Deductions is the
          first hero stat, and DeclarationBlock above renders its own Submit
          gated on `agreed` — so the footer's button was a second control for
          the same action. */}
    </div>
  )
}

/* ═══════════════════════════════════════════
   Modal Shell
   ═══════════════════════════════════════════ */

function ModalShell({
  title,
  subtitle,
  onClose,
  wide,
  children,
}: {
  title: string
  subtitle?: string
  onClose: () => void
  wide?: boolean
  children: React.ReactNode
}) {
  return (
    <div className="v2-overlay" onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className={`v2-modal${wide ? ' v2-modal--wide' : ''}`}>
        <div className="v2-modal-head">
          <div>
            <div className="v2-modal-title">{title}</div>
            {subtitle && <div className="v2-modal-subtitle">{subtitle}</div>}
          </div>
          <button className="v2-modal-close" onClick={onClose}>{'×'}</button>
        </div>
        <div className="v2-modal-body">
          {children}
        </div>
        <div className="v2-modal-footer">
          <button className="cta-btn" onClick={onClose}>Done</button>
        </div>
      </div>
    </div>
  )
}

/* ═══════════════════════════════════════════
   Rent Payment Modal Content
   ═══════════════════════════════════════════ */

function RentModalContent({
  rows,
  onAdd,
  onUpdate,
  onRemove,
}: {
  rows: RentRow[]
  onAdd: () => void
  onUpdate: (id: string, field: keyof RentRow, value: string | number) => void
  onRemove: (id: string) => void
}) {
  return (
    <div className="v2-card-list">
      {rows.map((r) => (
        <div key={r.id} className="div2-rent-card">
          <div className="div2-rent-grid">
            <div>
              <label className="field-label">From</label>
              <PopoverDateField
                value={r.fromDate}
                onChange={(value) => onUpdate(r.id, 'fromDate', value)}
              />
            </div>
            <div>
              <label className="field-label">To</label>
              <PopoverDateField
                value={r.toDate}
                onChange={(value) => onUpdate(r.id, 'toDate', value)}
              />
            </div>
            <div>
              <label className="field-label">Metro?</label>
              <select
                className="div2-input"
                value={r.isMetro}
                onChange={(e) => onUpdate(r.id, 'isMetro', e.target.value)}
              >
                <option value="">--</option>
                <option value="Yes">Yes</option>
                <option value="No">No</option>
              </select>
            </div>
            <div>
              <label className="field-label">Amount</label>
              <input
                type="number"
                className="div2-input div2-input--amount"
                value={r.amount || ''}
                placeholder="0.00"
                onChange={(e) =>
                  onUpdate(r.id, 'amount', parseFloat(e.target.value) || 0)
                }
              />
            </div>
            <div>
              <label className="field-label">Landlord PAN</label>
              <input
                type="text"
                className="div2-input"
                value={r.landlordPan}
                placeholder="PAN"
                onChange={(e) => onUpdate(r.id, 'landlordPan', e.target.value)}
              />
            </div>
            <div>
              <label className="field-label">Landlord Name</label>
              <input
                type="text"
                className="div2-input"
                value={r.landlordName}
                placeholder="Name"
                onChange={(e) => onUpdate(r.id, 'landlordName', e.target.value)}
              />
            </div>
            {/* All four are rejected by /execute when left empty. */}
            <div>
              <label className="field-label">Property Address</label>
              <input
                type="text"
                className="div2-input"
                value={r.propertyAddr}
                placeholder="Address of the rented property"
                onChange={(e) => onUpdate(r.id, 'propertyAddr', e.target.value)}
              />
            </div>
            <div>
              <label className="field-label">State</label>
              <input
                type="text"
                className="div2-input"
                value={r.state}
                placeholder="State"
                onChange={(e) => onUpdate(r.id, 'state', e.target.value)}
              />
            </div>
            <div>
              <label className="field-label">City</label>
              <input
                type="text"
                className="div2-input"
                value={r.city}
                placeholder="City"
                onChange={(e) => onUpdate(r.id, 'city', e.target.value)}
              />
            </div>
            <div>
              <label className="field-label">Landlord Address</label>
              <input
                type="text"
                className="div2-input"
                value={r.landlordAddr}
                placeholder="Landlord's address"
                onChange={(e) => onUpdate(r.id, 'landlordAddr', e.target.value)}
              />
            </div>
          </div>
          {rows.length > 1 && (
            <div className="div2-rent-actions">
              <button className="div2-remove-btn" onClick={() => onRemove(r.id)}>
                Remove
              </button>
            </div>
          )}
        </div>
      ))}
      <div className="div2-add-row">
        <button className="pill-btn" onClick={onAdd}>
          + Add Entry
        </button>
      </div>
    </div>
  )
}

/* ═══════════════════════════════════════════
   Deduction Modal Content (80C / Other / Income)
   ═══════════════════════════════════════════ */

function DeductionModalContent({
  items,
  amounts,
  onUpdate,
}: {
  items: { particular: string; maxLimit?: string }[]
  amounts: Record<number, string>
  onUpdate: (i: number, val: string) => void
}) {
  return (
    <div className="v2-card-list">
      {items.map((item, i) => {
        const filled = amounts[i] && parseFloat(amounts[i]) > 0
        return (
          <div
            key={i}
            className={`div2-deduction-item${filled ? ' div2-deduction-item--filled' : ''}`}
          >
            <div className="div2-deduction-body">
              <div className="div2-deduction-name">{item.particular}</div>
            </div>
            {item.maxLimit && (
              <span className="v2-card-tag v2-card-tag--amber">
                {item.maxLimit}
              </span>
            )}
            <div className="div2-deduction-end">
              <input
                type="number"
                className="div2-input div2-input--amount"
                value={amounts[i] ?? ''}
                placeholder="0.00"
                onChange={(e) => onUpdate(i, e.target.value)}
              />
            </div>
          </div>
        )
      })}
    </div>
  )
}

/* ═══════════════════════════════════════════
   Self Occupied Property Modal Content
   ═══════════════════════════════════════════ */

function SelfPropertyModalContent({
  form,
  onChange,
}: {
  form: SelfPropertyForm
  onChange: React.Dispatch<React.SetStateAction<SelfPropertyForm>>
}) {
  const set = <K extends keyof SelfPropertyForm>(
    field: K,
    value: SelfPropertyForm[K]
  ) => onChange((prev) => ({ ...prev, [field]: value }))

  return (
    <div className="div2-form-section">
      <div className="v2-form-grid">
        <div>
          <label className="field-label">Lender Name</label>
          <input
            type="text"
            className="form-control"
            value={form.lenderName}
            onChange={(e) => set('lenderName', e.target.value)}
          />
        </div>
        <div>
          <label className="field-label">Lender PAN</label>
          <input
            type="text"
            className="form-control"
            value={form.lenderPan}
            onChange={(e) => set('lenderPan', e.target.value)}
          />
        </div>
        <div className="field-full">
          <label className="field-label">Interest Amount</label>
          <input
            type="number"
            className="form-control"
            value={form.interestAmount || ''}
            placeholder="0.00"
            onChange={(e) =>
              set('interestAmount', parseFloat(e.target.value) || 0)
            }
          />
        </div>
      </div>
    </div>
  )
}

/* ═══════════════════════════════════════════
   Let Out Property Modal Content
   ═══════════════════════════════════════════ */

function LetPropertyModalContent({
  form,
  onChange,
}: {
  form: LetPropertyForm
  onChange: React.Dispatch<React.SetStateAction<LetPropertyForm>>
}) {
  const set = <K extends keyof LetPropertyForm>(
    field: K,
    value: LetPropertyForm[K]
  ) => onChange((prev) => ({ ...prev, [field]: value }))

  return (
    <div className="div2-form-section">
      <div className="v2-form-grid">
        <div>
          <label className="field-label">Gross Rent (Annual)</label>
          <input
            type="number"
            className="form-control"
            value={form.grossRentAnnual || ''}
            placeholder="0.00"
            onChange={(e) =>
              set('grossRentAnnual', parseFloat(e.target.value) || 0)
            }
          />
        </div>
        <div>
          <label className="field-label">Municipal Taxes Paid</label>
          <input
            type="number"
            className="form-control"
            value={form.municipalTaxesPaid || ''}
            placeholder="0.00"
            onChange={(e) =>
              set('municipalTaxesPaid', parseFloat(e.target.value) || 0)
            }
          />
        </div>
        <div>
          <label className="field-label">Unrealized Rent</label>
          <input
            type="number"
            className="form-control"
            value={form.unrealizedRent || ''}
            placeholder="0.00"
            onChange={(e) =>
              set('unrealizedRent', parseFloat(e.target.value) || 0)
            }
          />
        </div>
        <div>
          <label className="field-label">Interest on Housing Loan</label>
          <input
            type="number"
            className="form-control"
            value={form.interestOnHousingLoan || ''}
            placeholder="0.00"
            onChange={(e) =>
              set('interestOnHousingLoan', parseFloat(e.target.value) || 0)
            }
          />
        </div>
      </div>
    </div>
  )
}

/* ═══════════════════════════════════════════
   Previous Employment Modal Content
   ═══════════════════════════════════════════ */

function PrevEmploymentModalContent({
  form,
  onChange,
}: {
  form: PrevEmploymentForm
  onChange: React.Dispatch<React.SetStateAction<PrevEmploymentForm>>
}) {
  const set = <K extends keyof PrevEmploymentForm>(
    field: K,
    value: PrevEmploymentForm[K]
  ) => onChange((prev) => ({ ...prev, [field]: value }))

  return (
    <div className="div2-form-section">
      <div className="v2-form-grid">
        <div className="field-full">
          <label className="field-label">Previous Employer Name</label>
          <input
            type="text"
            className="form-control"
            value={form.employerName}
            onChange={(e) => set('employerName', e.target.value)}
          />
        </div>
        <div>
          <label className="field-label">Income from Previous Employment</label>
          <input
            type="number"
            className="form-control"
            value={form.income || ''}
            placeholder="0.00"
            onChange={(e) =>
              set('income', parseFloat(e.target.value) || 0)
            }
          />
        </div>
        <div>
          <label className="field-label">TDS by Previous Employer</label>
          <input
            type="number"
            className="form-control"
            value={form.tds || ''}
            placeholder="0.00"
            onChange={(e) => set('tds', parseFloat(e.target.value) || 0)}
          />
        </div>
        <div className="field-full">
          <label className="field-label">Provident Fund</label>
          <input
            type="number"
            className="form-control"
            value={form.providentFund || ''}
            placeholder="0.00"
            onChange={(e) =>
              set('providentFund', parseFloat(e.target.value) || 0)
            }
          />
        </div>
      </div>
    </div>
  )
}

/* ═══════════════════════════════════════════
   Tax Calculator Modal Content
   ═══════════════════════════════════════════ */

function TaxCalcModalContent() {
  return (
    <div>
      {/* Header row */}
      <div className="v2-kv-row" style={{ borderBottom: '2px solid var(--faint)' }}>
        <span className="v2-kv-label" style={{ flex: 2, fontWeight: 600, color: 'var(--text)' }}>Particulars</span>
        <span className="v2-kv-value" style={{ flex: 1, textAlign: 'right' }}>New Regime</span>
        <span className="v2-kv-value" style={{ flex: 1, textAlign: 'right' }}>Old Regime</span>
      </div>
      {TAX_CALCULATOR.map((row, i) => {
        const isTotal = row.particular === 'Total Tax Payable'
        return (
          <div
            key={i}
            className={`v2-kv-row${isTotal ? ' div2-tax-total' : ''}`}
            style={isTotal ? { background: 'var(--panel)', borderRadius: 'var(--radius-sm)', padding: '12px 0' } : undefined}
          >
            <span className="v2-kv-label" style={{ flex: 2 }}>{row.particular}</span>
            <span className={`v2-kv-value${isTotal ? ' v2-kv-value--mint' : ''}`} style={{ flex: 1, textAlign: 'right' }}>
              {fmt(row.newRegime)}
            </span>
            <span className={`v2-kv-value${isTotal ? ' v2-kv-value--mint' : ''}`} style={{ flex: 1, textAlign: 'right' }}>
              {fmt(row.oldRegime)}
            </span>
          </div>
        )
      })}
    </div>
  )
}
