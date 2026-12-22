// Income tax for salaried residents under 60, income up to ₹50 lakh (no surcharge).
// Slabs for tax year 2026-27, assumed unchanged in later years.
import type { LoanResult } from './loan.ts'

export type Claimant = 'student' | 'parent'
export interface TaxInput {
  claimant: Claimant        // only the person who took the loan can claim
  studentSalary: number     // gross, first job, per year
  salaryGrowth: number      // % a year
  parentIncome: number      // gross, per year
  otherDeductions: number   // 80C and similar, old regime only
}

export const NEW_STD = 75_000
export const OLD_STD = 50_000
const CESS = 1.04

function slabTax(t: number, slabs: [number, number][]): number {
  let tax = 0, from = 0
  for (const [upTo, rate] of slabs) {
    if (t <= from) break
    tax += (Math.min(t, upTo) - from) * rate
    from = upTo
  }
  return tax
}

export function oldRegimeTax(taxable: number): number {
  const t = Math.max(0, taxable)
  if (t <= 500_000) return 0 // rebate up to ₹12,500 clears it
  return slabTax(t, [[250_000, 0], [500_000, 0.05], [1_000_000, 0.2], [Infinity, 0.3]]) * CESS
}

export function newRegimeTax(taxable: number): number {
  const t = Math.max(0, taxable)
  if (t <= 1_200_000) return 0 // rebate up to ₹60,000 clears it
  const tax = slabTax(t, [[400_000, 0], [800_000, 0.05], [1_200_000, 0.1], [1_600_000, 0.15], [2_000_000, 0.2], [2_400_000, 0.25], [Infinity, 0.3]])
  return Math.min(tax, t - 1_200_000) * CESS // marginal relief just above ₹12 lakh
}

export interface TaxYear { year: number; interest: number; income: number; newTax: number; oldTax: number; saving: number; better: 'new' | 'old' }
export interface TaxResult { total: number; years: TaxYear[]; unusedYears: number }

/**
 * What the education-loan interest deduction is really worth: the drop in tax compared with
 * the best the borrower could do WITHOUT it. If the new regime is still cheaper, that is zero.
 */
export function taxBenefit(loan: LoanResult, courseYears: number, tax: TaxInput): TaxResult {
  const paid = Array.from(loan.interestByYear, v => v ?? 0)
  const start = paid.findIndex(v => v > 0.5)
  if (start < 0) return { total: 0, years: [], unusedYears: 0 }
  const job = Math.round(courseYears * 12)
  const years: TaxYear[] = []
  for (let y = start; y < start + 8 && y < paid.length; y++) {
    let income = tax.parentIncome
    if (tax.claimant === 'student') {
      const worked = Math.min(12, Math.max(0, y * 12 + 12 - job))
      const raises = Math.max(0, Math.floor((y * 12 - job) / 12))
      income = tax.studentSalary * Math.pow(1 + tax.salaryGrowth / 100, raises) * worked / 12
    }
    const interest = paid[y]
    const newTax = newRegimeTax(income - NEW_STD)
    const oldBase = income - OLD_STD - tax.otherDeductions
    const oldTax = oldRegimeTax(oldBase - interest)
    const saving = Math.min(newTax, oldRegimeTax(oldBase)) - Math.min(newTax, oldTax)
    years.push({ year: y + 1, interest, income, newTax, oldTax, saving, better: oldTax < newTax ? 'old' : 'new' })
  }
  return { total: years.reduce((s, r) => s + r.saving, 0), years, unusedYears: years.filter(r => r.interest > 0.5 && r.saving < 1).length }
}
