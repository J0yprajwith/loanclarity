// For people already paying EMIs: pay extra, pay a lump sum, or move the loan.
/** closes = false means the EMI is below the interest, or it would take over 100 years. */
export interface Payoff { months: number; interest: number; closes: boolean; balances: number[] }

export function payoff(balance: number, annualRate: number, monthly: number): Payoff {
  const r = annualRate / 1200
  let bal = Math.max(0, balance), months = 0, interest = 0
  const balances = [bal]
  if (bal > 0 && monthly <= bal * r + 0.01) return { months: Infinity, interest: Infinity, closes: false, balances }
  while (bal > 0.005 && months < 1200) {
    const i = bal * r
    bal = Math.max(0, bal + i - monthly)
    interest += i; months++
    balances.push(bal)
  }
  return { months, interest, closes: bal <= 0.005, balances }
}

export interface OwnLoan { balance: number; rate: number; emi: number; extra: number; lump: number; newRate: number; switchCost: number }

export function compareOwn(o: OwnLoan) {
  const now = payoff(o.balance, o.rate, o.emi)
  const extra = payoff(Math.max(0, o.balance - o.lump), o.rate, o.emi + o.extra)
  const moved = payoff(o.balance, o.newRate, o.emi)
  const switchSaving = now.closes && moved.closes ? now.interest - moved.interest - o.switchCost : NaN
  // first month in which the interest saved so far has paid for the cost of moving
  let breakEven = Infinity
  if (switchSaving > 0) {
    let a = o.balance, b = o.balance, saved = 0
    for (let m = 1; m <= now.months; m++) {
      const ia = a * o.rate / 1200, ib = b * o.newRate / 1200
      saved += ia - ib
      a = Math.max(0, a + ia - o.emi); b = Math.max(0, b + ib - o.emi)
      if (saved >= o.switchCost) { breakEven = m; break }
    }
  }
  return { now, extra, moved, switchSaving, breakEven }
}
