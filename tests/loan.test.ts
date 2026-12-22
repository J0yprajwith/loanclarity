import assert from 'node:assert/strict'
import { test as t } from 'node:test'
import { computeLoan, effectiveRate, emiFor, type LoanInput } from '../src/engine/loan.ts'
import { newRegimeTax, oldRegimeTax, taxBenefit, type TaxInput } from '../src/engine/tax.ts'
import { checkSubsidy } from '../src/engine/subsidy.ts'
import { compareOwn, payoff } from '../src/engine/existing.ts'
import { checkEmi, maxAffordable, moves } from '../src/engine/advice.ts'
import { inrWords } from '../src/engine/format.ts'

const base: LoanInput = {
  principal: 1_000_000, customYearly: [], disbursal: 'upfront', annualRate: 10, rateType: 'floating',
  rateChange: { enabled: false, afterYears: 6, newRate: 12, mode: 'emi' },
  courseYears: 4, graceMonths: 12, tenureYears: 10, compounding: 'simple', studyPlan: 'none', partialMonthly: 0, femaleConcession: false, serviceConcession: 'none', yearlyLump: 0, subsidy: 'none',
  processingFeePct: 0, gstOnFee: false, otherCharges: 0, insurance: 0, insuranceFinanced: false,
  extraMonthly: 0, prepayChargePct: 0,
}
const near = (a: number, b: number, tol = 1, msg = '') => assert.ok(Math.abs(a - b) <= tol, `${msg} ${a} vs ${b}`)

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
  near(effectiveRate(r), (Math.pow(1 + 10 / 1200, 12) - 1) * 100, 0.01)
})
t('fees push the effective rate up', () => {
  const r = computeLoan({ ...base, studyPlan: 'interest', processingFeePct: 2, gstOnFee: true })
  assert.ok(effectiveRate(r) > 10.5)
})

t('yearly table: payments add up to the total', () => {
  const r = computeLoan({ ...base, studyPlan: 'interest', processingFeePct: 1 })
  near(r.yearly.reduce((s, y) => s + y.paid, 0) + r.upfrontCosts, r.totalPaid, 0.5)
})


t('government worked example: 8% loan, ₹4L then ₹3L released, PM-Vidyalaxmi', () => {
  // Ministry of Education slides: on ₹7L outstanding, year interest ₹56,000, government pays ₹21,000, student ₹35,000
  const r = computeLoan({ ...base, disbursal: 'custom', customYearly: [400_000, 300_000], courseYears: 2, graceMonths: 0, annualRate: 8, subsidy: 'pmv', studyPlan: 'interest' })
  near(r.interestByYear[1], 35_000); near(r.moratoriumInterestGross, 32_000 + 56_000); near(r.subsidyAmount, 12_000 + 21_000)
})
t('subsidy stops one year after the course even with a longer grace period', () => {
  near(computeLoan({ ...base, graceMonths: 24, subsidy: 'pmv' }).subsidyAmount, 150_000)
})
t('part payment while studying reduces what is capitalised, rupee for rupee, with simple interest', () => {
  const r = computeLoan({ ...base, studyPlan: 'partial', partialMonthly: 2_000 })
  near(r.paidDuringStudy, 120_000); near(r.capitalised, 380_000)
})
t('part payment larger than the interest never goes below the borrowed amount', () => {
  const r = computeLoan({ ...base, studyPlan: 'partial', partialMonthly: 50_000 })
  near(r.capitalised, 0); near(r.paidDuringStudy, 500_000)
})
t('concessions', () => {
  near(computeLoan({ ...base, femaleConcession: true }).moratoriumInterestGross, 475_000)
  near(computeLoan({ ...base, studyPlan: 'interest', serviceConcession: 'study' }).paidDuringStudy, 450_000)
  near(computeLoan({ ...base, studyPlan: 'interest', serviceConcession: 'study' }).emi, 13215.07, 0.01, 'only during moratorium')
  near(computeLoan({ ...base, serviceConcession: 'study' }).totalPaid, computeLoan(base).totalPaid, 0.01, 'needs interest to be paid')
})
t('yearly lump sum shortens the loan', () => assert.ok(computeLoan({ ...base, yearlyLump: 50_000 }).repayMonths < 120))

t('800 random loans: money in equals money out', () => {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const pick = <T,>(a: readonly T[]) => a[Math.floor(rnd() * a.length)]
  for (let i = 0; i < 800; i++) {
    const inp: LoanInput = {
      principal: Math.round(rnd() * 5e6) + 10_000, customYearly: [1, 2, 3, 4, 5, 6].map(() => Math.round(rnd() * 5e5)),
      disbursal: pick(['upfront', 'yearly', 'semester', 'custom'] as const), annualRate: rnd() * 18, rateType: pick(['fixed', 'floating'] as const),
      rateChange: { enabled: rnd() > 0.5, afterYears: Math.floor(rnd() * 12), newRate: rnd() * 20, mode: pick(['emi', 'tenure'] as const) },
      courseYears: 1 + Math.floor(rnd() * 6), graceMonths: Math.floor(rnd() * 25), tenureYears: 1 + Math.floor(rnd() * 15),
      compounding: pick(['simple', 'quarterly', 'monthly'] as const), studyPlan: pick(['none', 'partial', 'interest'] as const), partialMonthly: rnd() * 20_000,
      femaleConcession: rnd() > 0.5, serviceConcession: pick(['none', 'study', 'full'] as const), subsidy: pick(['none', 'csis', 'pmv'] as const),
      processingFeePct: rnd() * 3, gstOnFee: rnd() > 0.5, otherCharges: rnd() * 10_000, insurance: rnd() * 40_000, insuranceFinanced: rnd() > 0.5,
      extraMonthly: pick([0, rnd() * 10_000]), yearlyLump: pick([0, rnd() * 50_000]), prepayChargePct: rnd() * 4,
    }
    const r = computeLoan(inp), tag = JSON.stringify(inp)
    const financed = inp.insuranceFinanced ? inp.insurance : 0
    near(r.totalPaid, r.loanAmount + financed + r.moratoriumInterestGross - r.subsidyAmount + r.repayInterest + r.upfrontCosts + r.prepayCharges, 1, tag)
    near(r.schedule.at(-1)!.balance, 0, 0.01, tag)
    assert.ok(r.repayMonths <= Math.max(180, inp.tenureYears * 12), tag)
    let bal = financed // every CSV row must follow from the one before it
    for (const m of r.schedule) { bal += m.released + m.interest - m.paid; near(bal, m.balance, 1, tag) }
    near(r.yearly.reduce((s, y) => s + y.paid, 0) + r.upfrontCosts + r.prepayCharges, r.totalPaid, 1, tag)
    assert.ok(r.subsidyAmount <= r.moratoriumInterestGross + 0.01 && r.capitalised >= -0.01 && Number.isFinite(effectiveRate(r)), tag)
  }
})

t('old regime: slabs, rebate, cess', () => {
  near(oldRegimeTax(500_000), 0); near(oldRegimeTax(600_000), 32_500 * 1.04); near(oldRegimeTax(1_200_000), 172_500 * 1.04)
})
t('new regime: rebate to ₹12L, marginal relief, slabs', () => {
  near(newRegimeTax(1_200_000), 0); near(newRegimeTax(1_210_000), 10_000 * 1.04)
  near(newRegimeTax(1_600_000), 120_000 * 1.04); near(newRegimeTax(2_400_000), 300_000 * 1.04)
})
const tax: TaxInput = { claimant: 'student', studentSalary: 800_000, salaryGrowth: 0, parentIncome: 0, otherDeductions: 150_000 }
t('deduction is worth nothing when the new regime already means zero tax', () => {
  const b = taxBenefit(computeLoan(base), 4, tax)
  near(b.total, 0); assert.equal(b.years.length, 8); assert.equal(b.unusedYears, 8)
})
t('deduction counts only what it saves over the best alternative', () => {
  const b = taxBenefit(computeLoan(base), 4, { ...tax, studentSalary: 1_500_000, otherDeductions: 400_000 })
  const y = b.years[0]
  near(y.saving, Math.min(newRegimeTax(1_425_000), oldRegimeTax(1_050_000)) - Math.min(newRegimeTax(1_425_000), oldRegimeTax(1_050_000 - y.interest)), 0.01)
  assert.ok(b.total > 0)
})

const e = { answered: true, income: 400_000, india: true, technical: true, qhei: true, otherAid: false, usedBefore: false }
t('subsidy rules', () => {
  assert.equal(checkSubsidy(e).scheme, 'csis')
  assert.equal(checkSubsidy({ ...e, technical: false }).scheme, 'pmv')
  assert.equal(checkSubsidy({ ...e, income: 800_000 }).scheme, 'pmv')
  for (const x of [{ income: 800_001 }, { india: false }, { otherAid: true }, { usedBefore: true }, { technical: false, qhei: false }]) assert.equal(checkSubsidy({ ...e, ...x }).scheme, 'none')
})

t('existing loan: payoff matches the EMI formula', () => {
  const p = payoff(1_000_000, 10, emiFor(1_000_000, 10, 120) + 0.0001)
  assert.equal(p.months, 120); near(p.interest, 13215.07 * 120 - 1_000_000, 2)
  assert.equal(payoff(1_000_000, 12, 9_000).closes, false)
})
t('existing loan: moving pays off only after its cost is recovered', () => {
  const c = compareOwn({ balance: 1_000_000, rate: 11, emi: 14_000, extra: 2_000, lump: 0, newRate: 9, switchCost: 10_000 })
  assert.ok(c.switchSaving > 0 && c.breakEven > 1 && c.breakEven < 24 && c.extra.months < c.now.months)
})

t('advice is ranked and every saving is reproducible', () => {
  const b = computeLoan(base), m = moves(base, b)
  assert.ok(m.length >= 5)
  m.forEach((x, i) => { near(x.saves, b.totalPaid - computeLoan({ ...base, ...x.patch }).totalPaid, 0.01); if (i) assert.ok(m[i - 1].saves >= x.saves) })
})
t('affordable loan sits just under the limit', () => {
  const p = maxAffordable(base, 50_000, 0.3)
  assert.ok(computeLoan({ ...base, principal: p }).emi <= 15_000 && computeLoan({ ...base, principal: p + 10_000 }).emi > 15_000)
})
t('EMI check: a match, and one-change explanations', () => {
  const emi = (p: Partial<LoanInput>) => Math.round(computeLoan({ ...base, ...p }).emi)
  assert.equal(checkEmi(base, emi({})).status, 'match')
  assert.equal(checkEmi(base, emi({ compounding: 'quarterly' })).matches[0].patch.compounding, 'quarterly')
  assert.equal(checkEmi(base, emi({ femaleConcession: true })).matches[0].patch.femaleConcession, true)
  assert.ok(checkEmi(base, emi({ annualRate: 10.5 })).matches.some(m => m.patch.annualRate === 10.5))
})
t('EMI check: spots an EMI quoted without study-time interest, and never says interest was paid', () => {
  const c = checkEmi(base, 13_215)
  assert.ok(c.principalOnly && !c.matches.some(m => m.patch.studyPlan))
})
t('keeping the EMI after a rate rise never runs past 15 years', () => {
  const r = computeLoan({ ...base, tenureYears: 15, disbursal: 'yearly', rateChange: { enabled: true, afterYears: 6, newRate: 13.2, mode: 'tenure' } })
  assert.equal(r.repayMonths, 180); assert.ok(r.emiRaised && r.emiAfterReset > r.emi)
})
t('rate advice still counts when a rate change is planned', () => {
  const inp: LoanInput = { ...base, rateChange: { enabled: true, afterYears: 0, newRate: 11, mode: 'emi' } }
  assert.ok(moves(inp, computeLoan(inp)).find(m => m.id === 'rate')!.saves > 50_000)
})
t('existing loan: no break-even is claimed when moving saves nothing', () => {
  const c = compareOwn({ balance: 1_000_000, rate: 10, emi: 14_000, extra: 0, lump: 0, newRate: 10, switchCost: 0 })
  assert.equal(c.breakEven, Infinity)
})
t('formatting', () => { assert.equal(inrWords(2_153_000), '₹21.53 lakh'); assert.equal(inrWords(-142_000), '−₹1.42 lakh'); assert.equal(inrWords(12_000_000), '₹1.20 crore') })
t('whole-loan 1% concession lowers the EMI too', () => {
  const r = computeLoan({ ...base, studyPlan: 'interest', serviceConcession: 'full' })
  near(r.paidDuringStudy, 450_000); near(r.emi, emiFor(1_000_000, 9, 120), 0.01)
})

// ---- figures published by others, reproduced to the rupee ----
t('published: fundabroad.com, SBI 9.65%, ₹40L, 24-month course + 6', () => {
  const sbi: LoanInput = { ...base, principal: 4_000_000, annualRate: 9.65, courseYears: 2, graceMonths: 6 }
  for (const [patch, added, emi10, total10, emi15, total15] of [
    [{ disbursal: 'upfront' }, 965_000, 64_654, 7_758_521, 52_296, 9_413_296],
    [{ disbursal: 'yearly' }, 772_000, 62_141, 7_456_931, 50_263, 9_047_382],
    [{ disbursal: 'yearly', studyPlan: 'interest' }, 0, 52_088, 7_022_571, 42_132, 8_355_723],
  ] as [Partial<LoanInput>, number, number, number, number, number][]) {
    const a = computeLoan({ ...sbi, ...patch }), b = computeLoan({ ...sbi, ...patch, tenureYears: 15 })
    near(a.capitalised, added); near(a.emi, emi10); near(a.totalPaid, total10); near(b.emi, emi15); near(b.totalPaid, total15)
  }
})
t('published: nbyula.com, 9.4%, four ₹10L releases six months apart, 30 months', () => {
  const n: LoanInput = { ...base, principal: 4_000_000, annualRate: 9.4, courseYears: 2, graceMonths: 6, disbursal: 'semester' }
  const a = computeLoan(n), b = computeLoan({ ...n, studyPlan: 'interest' }), c = computeLoan({ ...n, tenureYears: 15 })
  near(a.capitalised, 658_000); near(a.emi, 60_019); near(a.totalCostOfBorrowing, 3_202_238); near(a.schedule[30].balance, 4_634_469)
  near(b.emi, 51_540); near(b.totalCostOfBorrowing, 2_842_833); near(c.emi, 48_359); near(c.totalCostOfBorrowing, 4_704_676)
})
