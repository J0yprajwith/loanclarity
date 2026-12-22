import { computeLoan, disbursals, type LoanInput, type LoanResult } from './loan.ts'
import { inr } from './format.ts'

export interface Move { id: string; title: string; cost: string; saves: number; patch: Partial<LoanInput> }

/** Every realistic change to the plan, ranked by rupees saved against the current plan. */
export function moves(inp: LoanInput, base: LoanResult): Move[] {
  const list: (Omit<Move, 'saves' | 'cost'> & { cost: (r: LoanResult) => string })[] = []
  const perMonth = (r: LoanResult) => r.paidDuringStudy / Math.max(1, r.moratoriumMonths)
  if (inp.studyPlan !== 'interest') {
    list.push({ id: 'interest', title: 'Pay all the interest while studying', patch: { studyPlan: 'interest' }, cost: r => `About ${inr(perMonth(r))} a month on average until EMIs start` })
  }
  if (inp.studyPlan === 'none') {
    list.push({ id: 'partial', title: 'Pay ₹1,000 a month while studying', patch: { studyPlan: 'partial', partialMonthly: 1000 }, cost: () => '₹1,000 a month from the first month' })
  }
  if (inp.studyPlan === 'interest' && inp.serviceConcession === 'none') {
    list.push({ id: 'service', title: 'Ask for the 1% concession for paying interest on time', patch: { serviceConcession: 'study' }, cost: () => 'Free. Counted until EMIs start; SBI gives it for the whole loan' })
  }
  list.push({ id: 'rate', title: 'Get the rate down by 0.5%', patch: { annualRate: Math.max(0, inp.annualRate - 0.5) }, cost: () => 'Free. Show the bank a competing offer' })
  const more = inp.extraMonthly + 2000
  list.push({ id: 'extra', title: `Pay ${inr(2000)} a month more than the EMI`, patch: { extraMonthly: more }, cost: () => 'Starts once you are earning' })
  if (inp.yearlyLump === 0) list.push({ id: 'lump', title: 'Put ₹25,000 of each year’s bonus into the loan', patch: { yearlyLump: 25_000 }, cost: () => 'Once a year during repayment' })
  if (inp.tenureYears >= 6) {
    const t = inp.tenureYears - 3
    list.push({ id: 'tenure', title: `Repay over ${t} years instead of ${inp.tenureYears}`, patch: { tenureYears: t }, cost: r => `EMI goes up by ${inr(r.emi - base.emi)}` })
  }
  return list
    .map(m => { const r = computeLoan({ ...inp, ...m.patch }); return { ...m, cost: m.cost(r), saves: base.totalPaid - r.totalPaid } })
    .filter(m => m.saves > 500)
    .sort((a, b) => b.saves - a.saves)
}

/** Largest loan whose highest EMI stays within `share` of take-home pay. */
export function maxAffordable(inp: LoanInput, salary: number, share: number): number {
  const limit = salary * share
  const total = disbursals(inp).reduce((s, d) => s + d.amount, 0)
  const at = (p: number): LoanInput => inp.disbursal === 'custom'
    ? { ...inp, customYearly: inp.customYearly.map(v => total > 0 ? v * p / total : 0) }
    : { ...inp, principal: p }
  const peak = (p: number) => { const r = computeLoan(at(p)); return Math.max(r.emi, r.emiAfterReset) }
  let lo = 0, hi = 50_000_000
  for (let i = 0; i < 45; i++) { const mid = (lo + hi) / 2; if (peak(mid) <= limit) lo = mid; else hi = mid }
  return Math.floor(lo / 10_000) * 10_000
}

export interface EmiMatch { label: string; emi: number; patch: Partial<LoanInput> }

/** The bank's EMI differs from ours: find which loan terms would explain it. */
export function explainEmi(inp: LoanInput, bankEmi: number): EmiMatch[] {
  const comp = { simple: 'unpaid interest added once at the end', quarterly: 'unpaid interest compounded every quarter', monthly: 'unpaid interest compounded every month' } as const
  const rel = { upfront: 'money released all at once', yearly: 'money released yearly', semester: 'money released every semester' } as const
  const found: (EmiMatch & { gap: number; changes: number })[] = []
  const releases = inp.disbursal === 'custom' ? ['custom'] as const : ['upfront', 'yearly', 'semester'] as const
  for (const disbursal of releases) for (const compounding of ['simple', 'quarterly', 'monthly'] as const)
    for (const graceMonths of new Set([inp.graceMonths, 6, 12])) for (const studyPlan of new Set([inp.studyPlan, 'interest', 'none'] as const)) {
      const parts: string[] = []
      if (disbursal !== inp.disbursal && disbursal !== 'custom') parts.push(rel[disbursal])
      if (studyPlan !== inp.studyPlan) parts.push(studyPlan === 'interest' ? 'interest paid while studying' : 'no payments while studying')
      if (compounding !== inp.compounding) { if (studyPlan === 'interest') continue; parts.push(comp[compounding]) }
      if (graceMonths !== inp.graceMonths) parts.push(`a ${graceMonths}-month grace period`)
      if (!parts.length) continue
      const patch = { disbursal, compounding, graceMonths, studyPlan }
      const emi = computeLoan({ ...inp, ...patch }).emi
      const gap = Math.abs(emi / bankEmi - 1)
      if (gap <= 0.005) found.push({ label: parts.join(', '), emi, patch, gap, changes: parts.length })
    }
  const seen = new Set<string>()
  return found.sort((a, b) => a.changes - b.changes || a.gap - b.gap)
    .filter(f => !seen.has(f.label) && seen.add(f.label)).slice(0, 3)
}
