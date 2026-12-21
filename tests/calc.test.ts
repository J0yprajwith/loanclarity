import assert from 'node:assert/strict'
import { computeLoan, emiFor, oldRegimeTax, taxBenefit, type LoanInput, type TaxInput } from '../src/calc.ts'

const base: LoanInput = {
  principal: 1_000_000, customYearly: [], disbursal: 'upfront', annualRate: 10, rateType: 'floating',
  rateChange: { enabled: false, afterYears: 6, newRate: 12, mode: 'emi' },
  courseYears: 4, graceMonths: 12, tenureYears: 10, compounding: 'simple', studyPlan: 'none', subsidy: 'none',
  processingFeePct: 0, gstOnFee: false, otherCharges: 0, insurance: 0, insuranceFinanced: false,
  extraMonthly: 0, prepayChargePct: 0,
}
const near = (a: number, b: number, tol = 1, msg = '') => assert.ok(Math.abs(a - b) <= tol, `${msg} ${a} vs ${b}`)
let passed = 0
const t = (name: string, fn: () => void) => { fn(); passed++; console.log('✔', name) }

t('textbook EMI', () => near(emiFor(1_000_000, 10, 120), 13215.07, 0.01))

t('simple moratorium interest is capitalised', () => {
  const r = computeLoan(base)
  near(r.moratoriumInterestGross, 500_000); near(r.capitalised, 500_000)
  near(r.emi, emiFor(1_500_000, 10, 120), 0.01)
})

t('monthly compounding = (1+r)^60 growth', () => {
  const r = computeLoan({ ...base, compounding: 'monthly' })
  near(r.capitalised, 1_000_000 * (Math.pow(1 + 10 / 1200, 60) - 1), 0.5)
})

t('quarterly compounding sits between simple and monthly', () => {
  const s = computeLoan(base).capitalised, q = computeLoan({ ...base, compounding: 'quarterly' }).capitalised
  const m = computeLoan({ ...base, compounding: 'monthly' }).capitalised
  assert.ok(s < q && q < m)
  near(q, 1_000_000 * (Math.pow(1 + 0.025, 20) - 1), 0.5)
})

t('paying interest while studying keeps principal flat', () => {
  const r = computeLoan({ ...base, studyPlan: 'interest' })
  near(r.paidDuringStudy, 500_000); near(r.capitalised, 0); near(r.emi, 13215.07, 0.01)
})

t('CSIS covers all moratorium interest up to ₹10L', () => near(computeLoan({ ...base, subsidy: 'csis' }).capitalised, 0))
t('PM-Vidyalaxmi 3% on ₹10L for 60 months', () => near(computeLoan({ ...base, subsidy: 'pmv' }).subsidyAmount, 150_000))
t('subsidy capped at ₹10L of a ₹20L loan', () => near(computeLoan({ ...base, principal: 2_000_000, subsidy: 'pmv' }).subsidyAmount, 150_000))

t('yearly disbursal', () => near(computeLoan({ ...base, disbursal: 'yearly' }).moratoriumInterestGross, (2.5 + 5 + 7.5 + 10 + 10) * 1e5 * 0.1))
t('semester disbursal', () => {
  const r = computeLoan({ ...base, disbursal: 'semester' })
  // 8 parts of 1.25L every 6 months; balance steps 1.25,2.5..10 lakh for 6 months each, then 10L for grace
  const exp = [1, 2, 3, 4, 5, 6, 7, 8].reduce((s, k) => s + k * 125_000 * 6, 0) * 0.1 / 12 + 1_000_000 * 12 * 0.1 / 12
  near(r.moratoriumInterestGross, exp)
})
t('custom disbursal sets the loan amount', () => {
  const r = computeLoan({ ...base, disbursal: 'custom', customYearly: [400_000, 300_000, 200_000, 100_000] })
  near(r.loanAmount, 1_000_000)
  near(r.moratoriumInterestGross, (4 + 7 + 9 + 10 + 10) * 1e5 * 0.1)
})

t('fees, GST and insurance', () => {
  const r = computeLoan({ ...base, processingFeePct: 1, gstOnFee: true, otherCharges: 2_000, insurance: 15_000 })
  near(r.processingFee, 10_000); near(r.gstAmount, 1_800); near(r.upfrontCosts, 28_800)
})
t('financed insurance earns interest and is repaid', () => {
  const a = computeLoan(base), b = computeLoan({ ...base, insurance: 20_000, insuranceFinanced: true })
  near(b.repayPrincipal - a.repayPrincipal, 20_000 * 1.5, 0.5); near(b.loanAmount, 1_000_000)
})

t('prepayment shortens loan; fixed-rate charge applies, floating does not', () => {
  const a = computeLoan({ ...base, studyPlan: 'interest' })
  const f = computeLoan({ ...base, studyPlan: 'interest', extraMonthly: 5000, prepayChargePct: 2 })
  const x = computeLoan({ ...base, studyPlan: 'interest', extraMonthly: 5000, prepayChargePct: 2, rateType: 'fixed' })
  assert.ok(f.repayMonths < a.repayMonths); near(f.prepayCharges, 0)
  assert.ok(x.prepayCharges > 0); near(x.prepayCharges, (x.totalPaid - x.prepayCharges - f.totalPaid) + x.prepayCharges, 0.01)
})

t('loan fully closes', () => near(computeLoan(base).schedule.at(-1)!.balance, 0, 0.01))

t('rate reset: new EMI on remaining balance', () => {
  const r = computeLoan({ ...base, studyPlan: 'interest', rateChange: { enabled: true, afterYears: 7, newRate: 12, mode: 'emi' } })
  // balance after 24 EMIs at 10%
  let bal = 1_000_000; const e = emiFor(bal, 10, 120)
  for (let i = 0; i < 24; i++) bal = bal * (1 + 10 / 1200) - e
  near(r.emiAfterReset, emiFor(bal, 12, 96), 0.01); near(r.repayMonths, 120, 0)
})
t('rate reset: keep EMI, tenure stretches', () => {
  const r = computeLoan({ ...base, studyPlan: 'interest', rateChange: { enabled: true, afterYears: 7, newRate: 12, mode: 'tenure' } })
  assert.ok(r.repayMonths > 120); near(r.emiAfterReset, 13215.07, 0.01)
})
t('rate reset ignored for fixed-rate loans', () => {
  const r = computeLoan({ ...base, rateType: 'fixed', rateChange: { enabled: true, afterYears: 1, newRate: 15, mode: 'emi' } })
  near(r.totalPaid, computeLoan({ ...base, rateType: 'fixed' }).totalPaid, 0.01)
})

t('effective rate equals nominal (compounded) with no fees when interest is paid monthly', () => {
  const r = computeLoan({ ...base, studyPlan: 'interest' })
  near(r.effectiveAnnualRate, (Math.pow(1 + 10 / 1200, 12) - 1) * 100, 0.01)
})
t('fees push the effective rate up', () => {
  const r = computeLoan({ ...base, studyPlan: 'interest', processingFeePct: 2, gstOnFee: true })
  assert.ok(r.effectiveAnnualRate > 10.5)
})

t('yearly table: payments add up to the total', () => {
  const r = computeLoan({ ...base, studyPlan: 'interest', processingFeePct: 1 })
  near(r.yearly.reduce((s, y) => s + y.paid, 0) + r.upfrontCosts, r.totalPaid, 0.5)
})

t('old-regime tax: slabs, rebate, cess', () => {
  near(oldRegimeTax(500_000), 0)                         // rebate makes it nil
  near(oldRegimeTax(600_000), (12_500 + 20_000) * 1.04)  // 5% on 2.5L + 20% on 1L
  near(oldRegimeTax(1_200_000), (12_500 + 100_000 + 60_000) * 1.04)
})

const tax: TaxInput = { regime: 'old', claimant: 'student', studentSalary: 1_200_000, salaryGrowth: 0, parentIncome: 0, otherDeductions: 0 }
t('new regime gives no deduction', () => near(taxBenefit(computeLoan(base), base, { ...tax, regime: 'new' }).total, 0))
t('8-year window starts at repayment when nothing is paid during study', () => {
  const r = computeLoan(base); const tb = taxBenefit(r, base, tax)
  assert.equal(tb.windowStart, 5); assert.equal(tb.years.length, 8); assert.equal(tb.wastedYears, 0)
})
t('paying interest while studying (no income) burns deduction years', () => {
  const inp = { ...base, studyPlan: 'interest' as const }
  const tb = taxBenefit(computeLoan(inp), inp, tax)
  assert.equal(tb.windowStart, 0); assert.equal(tb.wastedYears, 4)
})
t('parent as borrower claims from year one', () => {
  const inp = { ...base, studyPlan: 'interest' as const }
  const tb = taxBenefit(computeLoan(inp), inp, { ...tax, claimant: 'parent', parentIncome: 1_500_000 })
  assert.equal(tb.wastedYears, 0)
  near(tb.years[0].saving, 100_000 * 0.3 * 1.04, 1)       // ₹1L interest in year 1 at 30% slab
})

console.log(`\nAll ${passed} calculation tests passed`)
