import type { LoanInput } from './engine/loan.ts'
import type { TaxInput } from './engine/tax.ts'
import type { Eligibility } from './engine/subsidy.ts'
import type { OwnLoan } from './engine/existing.ts'

export interface Offer { name: string; rate: number; fee: number; other: number; compounding: LoanInput['compounding'] }
export interface State {
  view: 'plan' | 'own'
  loan: Omit<LoanInput, 'subsidy'>
  elig: Eligibility
  applySubsidy: boolean
  salary: number
  share: number
  tax: TaxInput
  bankEmi: number
  offers: Offer[]
  own: OwnLoan
}

export const defaults: State = {
  view: 'plan',
  loan: {
    principal: 1_000_000, customYearly: [300_000, 250_000, 250_000, 200_000, 0, 0], disbursal: 'yearly',
    annualRate: 10, rateType: 'floating', rateChange: { enabled: false, afterYears: 6, newRate: 11, mode: 'emi' },
    courseYears: 4, graceMonths: 12, tenureYears: 10, compounding: 'simple', studyPlan: 'none', partialMonthly: 2_000,
    femaleConcession: false, serviceConcession: 'none',
    processingFeePct: 1, gstOnFee: true, otherCharges: 0, insurance: 0, insuranceFinanced: false,
    extraMonthly: 0, yearlyLump: 0, prepayChargePct: 2,
  },
  elig: { income: 1_000_000, india: true, technical: true, qhei: false, otherAid: false, usedBefore: false },
  applySubsidy: true,
  salary: 50_000,
  share: 0.3,
  tax: { claimant: 'student', studentSalary: 800_000, salaryGrowth: 8, parentIncome: 1_500_000, otherDeductions: 150_000 },
  bankEmi: 0,
  offers: [
    { name: 'Offer A', rate: 9.5, fee: 0, other: 0, compounding: 'simple' },
    { name: 'Offer B', rate: 9, fee: 1, other: 15_000, compounding: 'monthly' },
  ],
  own: { balance: 900_000, rate: 11, emi: 14_000, extra: 2_000, lump: 0, newRate: 9.5, switchCost: 10_000 },
}

const enums: Record<string, readonly unknown[]> = {
  view: ['plan', 'own'], disbursal: ['upfront', 'yearly', 'semester', 'custom'], rateType: ['fixed', 'floating'], mode: ['emi', 'tenure'],
  compounding: ['simple', 'quarterly', 'monthly'], studyPlan: ['none', 'partial', 'interest'], claimant: ['student', 'parent'], serviceConcession: ['none', 'study', 'full'],
}
export const limits: Record<string, [number, number]> = {
  principal: [10_000, 50_000_000], annualRate: [0, 30], newRate: [0, 30], rate: [0, 30], courseYears: [1, 6], graceMonths: [0, 36], tenureYears: [1, 20],
  afterYears: [0, 25], processingFeePct: [0, 10], fee: [0, 10], prepayChargePct: [0, 10], salaryGrowth: [0, 50], share: [0.1, 0.6],
}

/** Accept only values of the right type and range, so an old or edited link can never break the page. */
function merge<T>(base: T, given: unknown, key = ''): T {
  if (Array.isArray(base)) {
    if (!Array.isArray(given)) return base
    if (key === 'offers') return given.slice(0, 5).map(o => merge(defaults.offers[0], o)) as T
    return base.map((b, i) => merge(b, given[i])) as T
  }
  if (base !== null && typeof base === 'object') {
    if (given === null || typeof given !== 'object') return base
    return Object.fromEntries(Object.entries(base).map(([k, v]) => [k, merge(v, (given as Record<string, unknown>)[k], k)])) as T
  }
  if (typeof given !== typeof base) return base
  if (typeof base === 'number') {
    const n = given as unknown as number
    const [lo, hi] = limits[key] ?? [0, 1_000_000_000]
    return (Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : base) as T
  }
  if (typeof base === 'string') {
    if (enums[key]) return (enums[key].includes(given) ? given : base) as T
    return (given as unknown as string).slice(0, 40) as T
  }
  return given as T
}
export const restore = (given: unknown): State => merge(defaults, given)

const KEY = 'loanclarity.v2'
export function load(): State {
  try {
    const hash = location.hash.match(/^#s=(.+)$/)
    if (hash) {
      const bytes = Uint8Array.from(atob(hash[1].replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))
      history.replaceState(null, '', location.pathname)
      return restore(JSON.parse(new TextDecoder().decode(bytes)))
    }
    return restore(JSON.parse(localStorage.getItem(KEY) ?? 'null'))
  } catch { return defaults }
}
export const save = (s: State) => { try { localStorage.setItem(KEY, JSON.stringify(s)) } catch { /* private mode */ } }

/** The link carries loan terms only. Salary, family income and tax details stay out of it. */
export function shareUrl(s: State): string {
  const { salary: _a, tax: _b, elig: _c, ...rest } = s
  const bin = String.fromCharCode(...new TextEncoder().encode(JSON.stringify(rest)))
  return `${location.origin}${location.pathname}#s=${btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`
}
