import type { Subsidy } from './loan.ts'

export interface Eligibility {
  answered: boolean       // the person has touched the questions; until then we claim nothing
  income: number          // gross family income, per year
  india: boolean
  technical: boolean      // technical/professional course, NAAC/NBA accredited or regulator-approved
  qhei: boolean           // merit admission to an institution on the PM-Vidyalaxmi list
  otherAid: boolean       // another scholarship, fee reimbursement or interest scheme
  usedBefore: boolean     // interest subsidy already taken for an earlier degree
}

export function checkSubsidy(e: Eligibility): { scheme: Subsidy; reason: string } {
  if (!e.india) return { scheme: 'none', reason: 'Both schemes cover study in India only.' }
  if (e.otherAid) return { scheme: 'none', reason: 'Neither scheme can be combined with another scholarship, fee reimbursement or interest scheme.' }
  if (e.usedBefore) return { scheme: 'none', reason: 'The interest subsidy can be used only once, for one degree.' }
  if (e.income > 800_000) return { scheme: 'none', reason: 'Family income is above the ₹8 lakh limit.' }
  if (e.income <= 450_000 && e.technical) return { scheme: 'csis', reason: 'The government pays all the interest on up to ₹10 lakh until one year after your course. You apply through your bank or the PM-Vidyalaxmi portal, and must finish the course.' }
  if (e.qhei) return { scheme: 'pmv', reason: 'The government pays 3 percentage points of the interest on up to ₹10 lakh until one year after your course. You must apply on time each year, pass each year and finish the course. Only 1 lakh students a year get it, so approval is not certain.' }
  return {
    scheme: 'none',
    reason: e.income <= 450_000
      ? 'You are within the income limits, but need either an accredited technical or professional course, or merit admission to a listed institution.'
      : 'Above ₹4.5 lakh family income, you need merit admission to an institution on the PM-Vidyalaxmi list.',
  }
}
