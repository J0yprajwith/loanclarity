// LoanClarity calculation engine (v2). Pure functions only, so everything is unit-tested.
// Timeline: month 0 = first disbursal, assumed to fall at the start of a financial year (April).

export type Subsidy = 'none' | 'csis' | 'pmv'
export type StudyPlan = 'none' | 'interest'
export type Disbursal = 'upfront' | 'yearly' | 'semester' | 'custom'
export type Compounding = 'simple' | 'quarterly' | 'monthly'
export type RateType = 'fixed' | 'floating'
export type ResetMode = 'emi' | 'tenure'
export type Regime = 'new' | 'old'
export type Claimant = 'student' | 'parent'

export interface LoanInput {
  principal: number              // used unless disbursal = 'custom'
  customYearly: number[]         // amounts released at the start of each course year
  disbursal: Disbursal
  annualRate: number
  rateType: RateType
  rateChange: { enabled: boolean; afterYears: number; newRate: number; mode: ResetMode }
  courseYears: number
  graceMonths: number
  tenureYears: number
  compounding: Compounding       // how unpaid study-time interest is treated
  studyPlan: StudyPlan
  subsidy: Subsidy
  processingFeePct: number
  gstOnFee: boolean              // 18% GST on processing fee
  otherCharges: number           // documentation, stamp duty, etc (₹, one-time)
  insurance: number              // one-time premium (₹)
  insuranceFinanced: boolean     // true = added to loan amount
  extraMonthly: number
  prepayChargePct: number        // only applies to fixed-rate loans
}

export interface TaxInput {
  regime: Regime
  claimant: Claimant
  studentSalary: number          // gross annual salary in first job
  salaryGrowth: number           // % per year
  parentIncome: number           // gross annual income if a parent is the borrower
  otherDeductions: number        // other old-regime deductions (80C etc.)
}

export const SUBSIDY_CAP = 1_000_000
export const GST = 0.18
export const OLD_STD_DEDUCTION = 50_000

export interface MonthRow { month: number; phase: 'study' | 'repay'; balance: number }
export interface YearRow { year: number; interest: number; principal: number; paid: number; closing: number }

export interface LoanResult {
  loanAmount: number              // money released for education (excl. financed insurance)
  moratoriumMonths: number
  moratoriumInterestGross: number
  subsidyAmount: number
  paidDuringStudy: number
  capitalised: number
  repayPrincipal: number
  emi: number                     // EMI at the start of repayment
  emiAfterReset: number           // EMI after a rate change (= emi if none)
  repayMonths: number
  repayInterest: number
  upfrontCosts: number            // fee + GST + other charges + insurance paid upfront
  processingFee: number
  gstAmount: number
  prepayCharges: number
  totalPaid: number
  totalCostOfBorrowing: number
  effectiveAnnualRate: number     // true yearly cost including fees (IRR), %
  emiTooLow: boolean              // rate rose so much that EMI stopped covering interest
  interestByYear: number[]        // interest the borrower actually paid, per financial year
  yearly: YearRow[]
  schedule: MonthRow[]
}

export function emiFor(p: number, annualRate: number, months: number): number {
  if (p <= 0 || months <= 0) return 0
  const r = annualRate / 1200
  if (r === 0) return p / months
  const f = Math.pow(1 + r, months)
  return (p * r * f) / (f - 1)
}

export function disbursals(inp: LoanInput): { month: number; amount: number }[] {
  const Y = Math.max(1, Math.round(inp.courseYears))
  switch (inp.disbursal) {
    case 'upfront': return [{ month: 0, amount: inp.principal }]
    case 'yearly': return Array.from({ length: Y }, (_, k) => ({ month: 12 * k, amount: inp.principal / Y }))
    case 'semester': return Array.from({ length: 2 * Y }, (_, k) => ({ month: 6 * k, amount: inp.principal / (2 * Y) }))
    case 'custom': return Array.from({ length: Y }, (_, k) => ({ month: 12 * k, amount: Math.max(0, inp.customYearly[k] ?? 0) }))
  }
}

function rateAt(inp: LoanInput, m: number): number {
  const rc = inp.rateChange
  if (inp.rateType === 'floating' && rc.enabled && m >= Math.round(rc.afterYears * 12)) return rc.newRate
  return inp.annualRate
}

/** Monthly IRR of a cash-flow series, annualised (compound). Bisection = robust. */
function irrAnnual(flows: number[]): number {
  const npv = (r: number) => flows.reduce((s, c, i) => s + c / Math.pow(1 + r, i), 0)
  let lo = 0, hi = 0.05
  // borrower view: money received is +, payments are -. NPV rises with the discount rate.
  if (npv(lo) >= 0) return 0
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2
    if (npv(mid) < 0) lo = mid; else hi = mid
  }
  return (Math.pow(1 + lo, 12) - 1) * 100
}

export function computeLoan(inp: LoanInput): LoanResult {
  const plan = disbursals(inp)
  const loanAmount = plan.reduce((s, d) => s + d.amount, 0)
  const M = Math.max(0, Math.round(inp.courseYears * 12 + inp.graceMonths))
  const schedule: MonthRow[] = []
  const interestByYear: number[] = []
  const addYear = (m: number, v: number) => { const y = Math.floor(m / 12); interestByYear[y] = (interestByYear[y] ?? 0) + v }
  const flows: number[] = []
  const flow = (m: number, v: number) => { while (flows.length <= m) flows.push(0); flows[m] += v }
  const paidInYear: number[] = []
  const pay = (m: number, v: number) => { const y = Math.floor(m / 12); paidInYear[y] = (paidInYear[y] ?? 0) + v }

  // one-time costs
  const processingFee = (loanAmount * inp.processingFeePct) / 100
  const gstAmount = inp.gstOnFee ? processingFee * GST : 0
  const upfrontCosts = processingFee + gstAmount + inp.otherCharges + (inp.insuranceFinanced ? 0 : inp.insurance)
  flow(0, -upfrontCosts)

  // ---------- moratorium ----------
  let disbursed = inp.insuranceFinanced ? inp.insurance : 0
  let compounded = 0      // unpaid interest already added to the interest-bearing base
  let pending = 0         // unpaid interest not yet compounded
  let gross = 0, subsidy = 0, paidDuringStudy = 0
  for (let m = 0; m < M; m++) {
    for (const d of plan) if (d.month === m) { disbursed += d.amount; flow(m, d.amount) }
    const rate = rateAt(inp, m)
    const interest = (disbursed + compounded) * rate / 1200
    const frac = disbursed > 0 ? Math.min(disbursed, SUBSIDY_CAP) / disbursed : 0
    let s = 0
    if (inp.subsidy === 'csis') s = interest * frac
    else if (inp.subsidy === 'pmv' && rate > 0) s = interest * frac * (Math.min(3, rate) / rate)
    const net = interest - s
    gross += interest; subsidy += s
    if (inp.studyPlan === 'interest') {
      paidDuringStudy += net; addYear(m, net); flow(m + 1, -net); pay(m, net)
    } else if (inp.compounding === 'monthly') {
      compounded += net
    } else {
      pending += net
      if (inp.compounding === 'quarterly' && (m + 1) % 3 === 0) { compounded += pending; pending = 0 }
    }
    schedule.push({ month: m + 1, phase: 'study', balance: disbursed + compounded + pending })
  }
  // a disbursal scheduled after the moratorium (edge case) still counts
  for (const d of plan) if (d.month >= M) { disbursed += d.amount; flow(M, d.amount) }
  const capitalised = compounded + pending

  // ---------- repayment ----------
  const P = disbursed + capitalised
  const n = Math.max(1, Math.round(inp.tenureYears * 12))
  let emi = emiFor(P, rateAt(inp, M), n)
  const firstEmi = emi
  let bal = P, k = 0, repayInterest = 0, paidInRepay = 0, prepayCharges = 0, emiTooLow = false
  const resetMonth = Math.round(inp.rateChange.afterYears * 12)
  while (bal > 0.005 && k < 720) {
    const m = M + k
    const rate = rateAt(inp, m)
    if (inp.rateType === 'floating' && inp.rateChange.enabled && m === resetMonth && k > 0 && inp.rateChange.mode === 'emi') {
      emi = emiFor(bal, rate, Math.max(1, n - k))
    }
    const interest = bal * rate / 1200
    if (emi <= interest + 0.01) { emiTooLow = true; emi = emiFor(bal, rate, Math.max(12, n - k)) }
    let amt = emi + Math.max(0, inp.extraMonthly)
    if (amt > bal + interest) amt = bal + interest
    const extraPaid = Math.max(0, Math.min(inp.extraMonthly, amt - emi))
    const charge = inp.rateType === 'fixed' ? extraPaid * inp.prepayChargePct / 100 : 0
    bal = bal + interest - amt
    repayInterest += interest; paidInRepay += amt; prepayCharges += charge
    addYear(m, interest); flow(m + 1, -(amt + charge)); pay(m, amt)
    k++
    schedule.push({ month: m + 1, phase: 'repay', balance: Math.max(0, bal) })
  }

  // yearly table from the month-end balances
  const yearly: YearRow[] = []
  const totalYears = Math.ceil(schedule.length / 12)
  for (let y = 0; y < totalYears; y++) {
    const closing = schedule[Math.min(schedule.length - 1, y * 12 + 11)].balance
    const paid = paidInYear[y] ?? 0
    const interest = interestByYear[y] ?? 0
    yearly.push({ year: y + 1, interest, principal: Math.max(0, paid - interest), paid, closing })
  }

  const totalPaid = paidDuringStudy + paidInRepay + upfrontCosts + prepayCharges
  return {
    loanAmount,
    moratoriumMonths: M,
    moratoriumInterestGross: gross,
    subsidyAmount: subsidy,
    paidDuringStudy,
    capitalised,
    repayPrincipal: P,
    emi: firstEmi,
    emiAfterReset: emi,
    repayMonths: k,
    repayInterest,
    upfrontCosts,
    processingFee,
    gstAmount,
    prepayCharges,
    totalPaid,
    totalCostOfBorrowing: totalPaid - loanAmount,
    effectiveAnnualRate: irrAnnual(flows),
    emiTooLow,
    interestByYear,
    yearly,
    schedule,
  }
}

/* ---------------- tax (old regime, individuals below 60, income up to ₹50 lakh) ---------------- */

export function oldRegimeTax(taxable: number): number {
  const t = Math.max(0, taxable)
  let tax = 0
  if (t > 250_000) tax += (Math.min(t, 500_000) - 250_000) * 0.05
  if (t > 500_000) tax += (Math.min(t, 1_000_000) - 500_000) * 0.2
  if (t > 1_000_000) tax += (t - 1_000_000) * 0.3
  if (t <= 500_000) tax = Math.max(0, tax - 12_500)   // rebate (old regime)
  return tax * 1.04                                   // 4% health & education cess
}

export interface TaxYear { year: number; interest: number; income: number; saving: number }
export interface TaxResult { total: number; years: TaxYear[]; wastedYears: number; windowStart: number }

export function taxBenefit(loan: LoanResult, inp: LoanInput, tax: TaxInput): TaxResult {
  const ib = loan.interestByYear
  const start = ib.findIndex(v => (v ?? 0) > 0.5)
  if (tax.regime === 'new' || start < 0) return { total: 0, years: [], wastedYears: 0, windowStart: Math.max(0, start) }
  const jobStart = Math.round(inp.courseYears * 12)
  const years: TaxYear[] = []
  let wasted = 0
  for (let y = start; y < start + 8 && y < ib.length; y++) {
    let income: number
    if (tax.claimant === 'parent') income = tax.parentIncome
    else {
      const worked = Math.min(12, Math.max(0, y * 12 + 12 - jobStart))
      const yearsIn = Math.max(0, Math.floor((y * 12 - jobStart) / 12))
      income = tax.studentSalary * Math.pow(1 + tax.salaryGrowth / 100, yearsIn) * worked / 12
    }
    const taxable = Math.max(0, income - (income > 0 ? OLD_STD_DEDUCTION : 0) - tax.otherDeductions)
    const interest = ib[y] ?? 0
    const saving = oldRegimeTax(taxable) - oldRegimeTax(taxable - interest)
    if (interest > 0 && saving < 1) wasted++
    years.push({ year: y + 1, interest, income, saving })
  }
  return { total: years.reduce((s, r) => s + r.saving, 0), years, wastedYears: wasted, windowStart: start }
}

export const inr = (v: number) => '₹' + Math.round(v).toLocaleString('en-IN')
export const inrShort = (v: number) => {
  const a = Math.abs(v)
  if (a >= 1e7) return '₹' + (v / 1e7).toFixed(2) + ' Cr'
  if (a >= 1e5) return '₹' + (v / 1e5).toFixed(2) + ' L'
  return inr(v)
}
