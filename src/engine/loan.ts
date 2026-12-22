// LoanClarity loan engine. Pure functions only, so everything is unit-tested.
// Timeline: month 0 = first disbursal, assumed to fall at the start of a financial year (April).

export type Subsidy = 'none' | 'csis' | 'pmv'
export type StudyPlan = 'none' | 'partial' | 'interest'
export type Disbursal = 'upfront' | 'yearly' | 'semester' | 'custom'
export type Compounding = 'simple' | 'quarterly' | 'monthly'
/** How long the 1% lasts: until EMIs start (model scheme, many banks) or the whole loan (SBI). */
export type ServiceConcession = 'none' | 'study' | 'full'
export type RateType = 'fixed' | 'floating'
export type ResetMode = 'emi' | 'tenure'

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
  partialMonthly: number         // ₹ a month while studying, when studyPlan = 'partial'
  femaleConcession: boolean
  serviceConcession: ServiceConcession // only has effect when studyPlan = 'interest'
  subsidy: Subsidy
  processingFeePct: number
  gstOnFee: boolean              // 18% GST on processing fee
  otherCharges: number           // documentation, stamp duty, etc (₹, one-time)
  insurance: number              // one-time premium (₹)
  insuranceFinanced: boolean     // true = added to loan amount
  extraMonthly: number
  yearlyLump: number             // one extra payment every 12th EMI month
  prepayChargePct: number        // only applies to fixed-rate loans
}

export const SUBSIDY_CAP = 1_000_000
export const GST = 0.18
export const MAX_TERM = 180 // months of EMIs; the usual ceiling after the moratorium
export const FEMALE_CONCESSION = 0.5   // % a year, whole loan (IBA model scheme; bank must confirm)
export const SERVICE_CONCESSION = 1     // % a year, if interest is paid as it falls due while studying

export interface MonthRow { month: number; phase: 'study' | 'repay'; balance: number; borrowed: number; released: number; interest: number; paid: number }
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
  flows: number[]                 // borrower's cash flows by month, for effectiveRate()
  emiRaised: boolean              // keeping the old EMI after a rate rise would run past MAX_TERM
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
  const changed = inp.rateType === 'floating' && rc.enabled && m >= Math.round(rc.afterYears * 12)
  let rate = changed ? rc.newRate : inp.annualRate
  if (inp.femaleConcession) rate -= FEMALE_CONCESSION
  const moratorium = Math.round(inp.courseYears * 12 + inp.graceMonths)
  if (inp.studyPlan === 'interest' && (inp.serviceConcession === 'full' || (inp.serviceConcession === 'study' && m < moratorium))) rate -= SERVICE_CONCESSION
  return Math.max(0, rate)
}

/** True yearly cost in %, counting fees and timing: the IRR of the loan's cash flows, compounded. Slow, so call it only to display. */
export function effectiveRate({ flows }: LoanResult): number {
  const npv = (r: number) => flows.reduce((s, c, i) => s + c / Math.pow(1 + r, i), 0)
  let lo = 0, hi = 0.05
  // borrower view: money received is +, payments are -. NPV rises with the discount rate.
  if (npv(lo) >= 0) return 0
  for (let i = 0; i < 40; i++) {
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
    let released = 0
    for (const d of plan) if (d.month === m) { disbursed += d.amount; released += d.amount; flow(m, d.amount) }
    const rate = rateAt(inp, m)
    const interest = (disbursed + compounded) * rate / 1200
    // Both schemes stop one year after the course ends, even if the bank allows a longer grace period.
    const subsidised = m < Math.round(inp.courseYears * 12) + 12
    const frac = subsidised && disbursed > 0 ? Math.min(disbursed, SUBSIDY_CAP) / disbursed : 0
    let s = 0
    if (inp.subsidy === 'csis') s = interest * frac
    else if (inp.subsidy === 'pmv' && rate > 0) s = interest * frac * (Math.min(3, rate) / rate)
    const net = interest - s
    gross += interest; subsidy += s
    pending += net
    const due = inp.studyPlan === 'interest' ? pending + compounded
      : inp.studyPlan === 'partial' ? Math.min(Math.max(0, inp.partialMonthly), pending + compounded) : 0
    if (due > 0) {
      const fromPending = Math.min(due, pending)
      pending -= fromPending
      compounded -= due - fromPending
      paidDuringStudy += due; addYear(m, due); flow(m + 1, -due); pay(m, due)
    }
    if (inp.compounding === 'monthly' || (inp.compounding === 'quarterly' && (m + 1) % 3 === 0)) {
      compounded += pending; pending = 0
    }
    schedule.push({ month: m + 1, phase: 'study', balance: disbursed + compounded + pending, borrowed: disbursed, released, interest: net, paid: Math.max(0, due) })
  }
  // a disbursal scheduled after the moratorium (edge case) still counts
  for (const d of plan) if (d.month >= M) { disbursed += d.amount; flow(M, d.amount) }
  const capitalised = compounded + pending

  // ---------- repayment ----------
  const P = disbursed + capitalised
  const n = Math.max(1, Math.round(inp.tenureYears * 12))
  let emi = emiFor(P, rateAt(inp, M), n)
  const firstEmi = emi
  let bal = P, k = 0, repayInterest = 0, paidInRepay = 0, prepayCharges = 0, emiRaised = false
  const resetMonth = Math.round(inp.rateChange.afterYears * 12)
  while (bal > 0.005 && k < 720) {
    const m = M + k
    const rate = rateAt(inp, m)
    if (inp.rateType === 'floating' && inp.rateChange.enabled && m === resetMonth && k > 0 && inp.rateChange.mode === 'emi') {
      emi = emiFor(bal, rate, Math.max(1, n - k))
    }
    const interest = bal * rate / 1200
    if (inp.rateType === 'floating' && inp.rateChange.enabled && m === resetMonth && k > 0 && inp.rateChange.mode === 'tenure') {
      const left = Math.max(n, MAX_TERM) - k, needed = emiFor(bal, rate, left)
      if (emi < needed - 0.01) { emi = needed; emiRaised = true }
    }
    const extra = Math.max(0, inp.extraMonthly) + ((k + 1) % 12 === 0 ? Math.max(0, inp.yearlyLump) : 0)
    let amt = emi + extra
    if (amt > bal + interest) amt = bal + interest
    const extraPaid = Math.max(0, amt - emi)
    const charge = inp.rateType === 'fixed' ? extraPaid * inp.prepayChargePct / 100 : 0
    bal = bal + interest - amt
    repayInterest += interest; paidInRepay += amt; prepayCharges += charge
    addYear(m, interest); flow(m + 1, -(amt + charge)); pay(m, amt)
    k++
    schedule.push({ month: m + 1, phase: 'repay', balance: Math.max(0, bal), borrowed: disbursed, released: 0, interest, paid: amt })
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
    flows,
    emiRaised,
    interestByYear,
    yearly,
    schedule,
  }
}
