export const inr = (v: number) => (v < -0.5 ? '−' : '') + '₹' + Math.round(Math.abs(v)).toLocaleString('en-IN')

/** ₹21.53 lakh, ₹1.20 crore. Falls back to full rupees below one lakh. */
export const inrWords = (v: number) => {
  const a = Math.abs(v), sign = v < 0 ? '−' : ''
  if (a >= 9_999_500) return `${sign}₹${(a / 1e7).toFixed(2).replace(/\.00$/, '')} crore`
  if (a >= 99_999.5) return `${sign}₹${(a / 1e5).toFixed(2).replace(/\.00$/, '')} lakh`
  return inr(v)
}

export const inrAxis = (v: number) => v === 0 ? '0' : v >= 1e7 ? `₹${+(v / 1e7).toFixed(2)}Cr` : v >= 1e5 ? `₹${+(v / 1e5).toFixed(1)}L` : `₹${Math.round(v / 1000)}k`

export const span = (months: number) => {
  const y = Math.floor(months / 12), m = Math.round(months % 12)
  const ys = y ? `${y} year${y > 1 ? 's' : ''}` : '', ms = m ? `${m} month${m > 1 ? 's' : ''}` : ''
  return [ys, ms].filter(Boolean).join(' ') || '0 months'
}
