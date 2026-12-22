import { computeLoan, disbursals, emiFor, type LoanInput, type LoanResult } from './loan.ts'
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
  const cut = Math.min(0.5, inp.annualRate)
  // a better margin carries through a later rate change, so lower both
  list.push({ id: 'rate', title: `Get the rate down by ${+cut.toFixed(2)}%`, patch: { annualRate: inp.annualRate - cut, rateChange: { ...inp.rateChange, newRate: Math.max(0, inp.rateChange.newRate - cut) } }, cost: () => 'Free. Show the bank a competing offer' })
  const more = inp.extraMonthly + 2000
  list.push({ id: 'extra', title: inp.extraMonthly > 0 ? `Pay another ${inr(2000)} a month` : `Pay ${inr(2000)} a month more than the EMI`, patch: { extraMonthly: more }, cost: () => 'Starts once you are earning' })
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
  let lo = 0, hi = 5_000 // in steps of ₹10,000, up to ₹5 crore
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (peak(mid * 10_000) <= limit) lo = mid; else hi = mid }
  return lo * 10_000
}

export interface EmiMatch { label: string; patch: Partial<LoanInput> }
export interface EmiCheck { status: 'match' | 'differs'; principalOnly: boolean; matches: EmiMatch[] }

/** Compare the bank's EMI with ours, and look for ordinary differences in terms that could explain a gap. */
export function checkEmi(inp: LoanInput, bankEmi: number): EmiCheck {
  const close = (emi: number, tol: number) => Math.abs(emi / bankEmi - 1) <= tol
  const now = computeLoan(inp)
  if (close(now.emi, 0.003)) return { status: 'match', principalOnly: false, matches: [] }
  // Letters often quote the EMI on the sanctioned amount and leave study-time interest out.
  const principalOnly = now.capitalised > 1 && close(emiFor(now.loanAmount, inp.annualRate, Math.round(inp.tenureYears * 12)), 0.003)

  const single: EmiMatch[] = []
  if (!inp.femaleConcession) single.push({ label: 'The 0.5% concession for women', patch: { femaleConcession: true } })
  for (const d of [-0.25, 0.25, -0.5, 0.5, -1, 1]) if (inp.annualRate + d >= 0) single.push({ label: `A rate of ${+(inp.annualRate + d).toFixed(2)}%`, patch: { annualRate: inp.annualRate + d } })
  for (const y of [5, 7, 10, 12, 15]) if (y !== inp.tenureYears) single.push({ label: `Repayment over ${y} years`, patch: { tenureYears: y } })
  for (const g of [6, 12]) if (g !== inp.graceMonths) single.push({ label: `A ${g}-month grace period`, patch: { graceMonths: g } })
  const comp: EmiMatch[] = inp.studyPlan === 'interest' ? [] : ([['simple', 'Unpaid interest added once, at the end'], ['quarterly', 'Unpaid interest compounded every quarter'], ['monthly', 'Unpaid interest compounded every month']] as const)
    .filter(([c]) => c !== inp.compounding).map(([compounding, label]) => ({ label, patch: { compounding } }))
  const release: EmiMatch[] = inp.disbursal === 'custom' ? [] : ([['upfront', 'Money released all at once'], ['yearly', 'Money released yearly'], ['semester', 'Money released every semester']] as const)
    .filter(([d]) => d !== inp.disbursal).map(([disbursal, label]) => ({ label, patch: { disbursal } }))
  single.push(...comp, ...release)
  if (inp.studyPlan !== 'interest' && !principalOnly) single.push({ label: 'All the interest paid while studying', patch: { studyPlan: 'interest' } })

  const fits = (list: EmiMatch[]) => list
    .map(m => ({ m, gap: Math.abs(computeLoan({ ...inp, ...m.patch }).emi / bankEmi - 1) }))
    .filter(x => x.gap <= 0.002).sort((a, b) => a.gap - b.gap).map(x => x.m)
  let matches = fits(single)
  // Only if no single change fits, try the two that most often differ together.
  if (!matches.length && !principalOnly) matches = fits(comp.flatMap(c => release.map(r => ({ label: `${r.label}, ${c.label[0].toLowerCase()}${c.label.slice(1)}`, patch: { ...c.patch, ...r.patch } }))))
  return { status: 'differs', principalOnly, matches: matches.slice(0, 3) }
}
