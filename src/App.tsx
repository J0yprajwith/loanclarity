import { useMemo, useState, type ReactNode } from 'react'
import {
  computeLoan, taxBenefit, inr, inrShort,
  type LoanInput, type TaxInput, type Subsidy, type StudyPlan, type Disbursal, type Compounding, type MonthRow,
} from './calc'

/* ---------------- small UI pieces ---------------- */

function Field({ label, hint, value, onChange, min, max, step, suffix }: {
  label: string; hint?: ReactNode; value: number; onChange: (v: number) => void
  min: number; max: number; step: number; suffix?: string
}) {
  const pct = max > min ? ((Math.min(max, Math.max(min, value)) - min) / (max - min)) * 100 : 0
  return (
    <label className="block">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-sm font-medium text-slate-700">{label}</span>
        <span className="flex items-center gap-1">
          <input type="number" inputMode="decimal" value={value} min={min} max={max} step={step}
            onChange={e => onChange(Math.max(0, Number(e.target.value) || 0))}
            className="num-input" />
          <span className="w-9 text-xs text-slate-400">{suffix ?? ''}</span>
        </span>
      </div>
      <input type="range" value={Math.min(max, Math.max(min, value))} min={min} max={max} step={step}
        onChange={e => onChange(Number(e.target.value))} className="range mt-3 w-full"
        style={{ background: `linear-gradient(to right, var(--color-blue-600) ${pct}%, var(--color-slate-200) ${pct}%)` }} />
      {hint && <p className="mt-1.5 text-xs leading-relaxed text-slate-500">{hint}</p>}
    </label>
  )
}

function Money({ label, value, onChange, hint }: { label: string; value: number; onChange: (v: number) => void; hint?: string }) {
  return (
    <label className="block">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium text-slate-700">{label}</span>
        <span className="flex items-center gap-1">
          <input type="number" inputMode="numeric" value={value} min={0} step={1000}
            onChange={e => onChange(Math.max(0, Number(e.target.value) || 0))}
            className="num-input" />
          <span className="w-9 text-xs text-slate-400">₹</span>
        </span>
      </div>
      {hint && <p className="mt-1.5 text-xs leading-relaxed text-slate-500">{hint}</p>}
    </label>
  )
}

function Segmented<T extends string>({ label, value, options, onChange, hint }: {
  label: string; value: T; options: { v: T; t: string; d?: string }[]; onChange: (v: T) => void; hint?: string
}) {
  return (
    <div>
      <span className="text-sm font-medium text-slate-700">{label}</span>
      <div className={`mt-2 grid gap-2 ${options.length === 4 ? 'grid-cols-2' : options.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
        {options.map(o => (
          <button key={o.v} type="button" onClick={() => onChange(o.v)}
            className={`rounded-xl border px-3 py-2.5 text-left text-xs transition ${value === o.v
              ? 'border-blue-600 bg-blue-50/70 text-blue-900 shadow-[0_0_0_1px_theme(colors.blue.600)]'
              : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'}`}>
            <div className="font-semibold">{o.t}</div>
            {o.d && <div className="mt-0.5 text-[11px] leading-tight text-slate-500">{o.d}</div>}
          </button>
        ))}
      </div>
      {hint && <p className="mt-1.5 text-xs leading-relaxed text-slate-500">{hint}</p>}
    </div>
  )
}

const YesNo = ({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) => (
  <div className="flex items-center justify-between gap-3">
    <span className="text-sm leading-snug text-slate-700">{label}</span>
    <div className="flex shrink-0 rounded-full bg-slate-100 p-0.5 text-xs font-semibold">
      {[true, false].map(v => (
        <button key={String(v)} type="button" onClick={() => onChange(v)}
          className={`rounded-full px-3.5 py-1 transition ${value === v ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}>{v ? 'Yes' : 'No'}</button>
      ))}
    </div>
  </div>
)

function Stat({ label, value, sub, tone = 'default' }: { label: string; value: string; sub?: string; tone?: 'default' | 'bad' | 'good' | 'brand' }) {
  const c = { default: 'text-slate-900', bad: 'text-rose-600', good: 'text-emerald-600', brand: 'text-blue-700' }[tone]
  return (
    <div className="rounded-xl bg-slate-50 p-4 ring-1 ring-slate-100">
      <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">{label}</div>
      <div className={`mt-1.5 text-xl font-bold tabular-nums tracking-tight ${c}`}>{value}</div>
      {sub && <div className="mt-1 text-xs leading-snug text-slate-500">{sub}</div>}
    </div>
  )
}

function Card({ title, children, id, note }: { title: string; children: ReactNode; id?: string; note?: string }) {
  return (
    <section id={id} className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-7">
      <h2 className="text-[15px] font-semibold tracking-tight text-slate-900">{title}</h2>
      {note && <p className="mt-1 text-[13px] leading-relaxed text-slate-500">{note}</p>}
      <div className="mt-5">{children}</div>
    </section>
  )
}

function Step({ n, title, summary, children, defaultOpen = false }: { n: number; title: string; summary?: string; children: ReactNode; defaultOpen?: boolean }) {
  return (
    <details open={defaultOpen} className="group rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] open:pb-5">
      <summary className="flex cursor-pointer list-none items-center gap-3 px-5 py-4 select-none">
        <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-blue-50 text-[11px] font-bold text-blue-700 ring-1 ring-blue-100">{n}</span>
        <span className="flex-1 text-[15px] font-semibold tracking-tight text-slate-900">{title}</span>
        {summary && <span className="truncate text-xs text-slate-500 group-open:hidden">{summary}</span>}
        <svg className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-open:rotate-180" viewBox="0 0 20 20" fill="currentColor"><path d="M5.3 7.3a1 1 0 0 1 1.4 0L10 10.6l3.3-3.3a1 1 0 1 1 1.4 1.4l-4 4a1 1 0 0 1-1.4 0l-4-4a1 1 0 0 1 0-1.4Z" /></svg>
      </summary>
      <div className="border-t border-slate-100 px-5 pt-5">{children}</div>
    </details>
  )
}

/* ---------------- balance chart (plain SVG) ---------------- */

function BalanceChart({ rows, principal }: { rows: MonthRow[]; principal: number }) {
  const W = 640, H = 220, pad = { l: 56, r: 12, t: 12, b: 28 }
  if (rows.length === 0) return null
  const maxY = Math.max(principal, ...rows.map(r => r.balance)) * 1.08
  const x = (m: number) => pad.l + ((m - 1) / Math.max(1, rows.length - 1)) * (W - pad.l - pad.r)
  const y = (v: number) => pad.t + (1 - v / maxY) * (H - pad.t - pad.b)
  const path = rows.map((r, i) => `${i ? 'L' : 'M'}${x(r.month).toFixed(1)},${y(r.balance).toFixed(1)}`).join('')
  const studyEnd = rows.filter(r => r.phase === 'study').length
  const ticks = [0, 0.25, 0.5, 0.75, 1].map(f => f * maxY)
  const step = rows.length > 360 ? 120 : rows.length > 240 ? 60 : 24
  const yearTicks: number[] = []
  for (let m = 12; m <= rows.length; m += step) yearTicks.push(m)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Outstanding loan balance over time">
      {studyEnd > 0 && <rect x={x(1)} y={pad.t} width={x(studyEnd) - x(1)} height={H - pad.t - pad.b} fill="#eff6ff" />}
      {ticks.map(t => (
        <g key={t}>
          <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="#e2e8f0" />
          <text x={pad.l - 6} y={y(t) + 4} textAnchor="end" fontSize="10" fill="#64748b">{inrShort(t)}</text>
        </g>
      ))}
      {yearTicks.map(m => <text key={m} x={x(m)} y={H - 8} textAnchor="middle" fontSize="10" fill="#64748b">Yr {m / 12}</text>)}
      <line x1={pad.l} x2={W - pad.r} y1={y(principal)} y2={y(principal)} stroke="#94a3b8" strokeDasharray="4 4" />
      <text x={W - pad.r} y={y(principal) - 4} textAnchor="end" fontSize="10" fill="#64748b">amount borrowed</text>
      <path d={path} fill="none" stroke="#1d4ed8" strokeWidth="2.5" strokeLinejoin="round" />
      {studyEnd > 0 && <text x={x(1) + 6} y={pad.t + 14} fontSize="10" fill="#1e40af">studying + grace</text>}
    </svg>
  )
}

/* ---------------- main app ---------------- */

interface Offer { name: string; rate: number; fee: number }

export default function App() {
  const [inp, setInp] = useState<LoanInput>({
    principal: 1_000_000, customYearly: [300_000, 250_000, 250_000, 200_000], disbursal: 'yearly',
    annualRate: 10, rateType: 'floating', rateChange: { enabled: false, afterYears: 6, newRate: 11, mode: 'emi' },
    courseYears: 4, graceMonths: 12, tenureYears: 10, compounding: 'simple', studyPlan: 'none', subsidy: 'none',
    processingFeePct: 1, gstOnFee: true, otherCharges: 0, insurance: 0, insuranceFinanced: false,
    extraMonthly: 0, prepayChargePct: 2,
  })
  const set = <K extends keyof LoanInput>(k: K) => (v: LoanInput[K]) => setInp(p => ({ ...p, [k]: v }))
  const setRC = (patch: Partial<LoanInput['rateChange']>) => setInp(p => ({ ...p, rateChange: { ...p.rateChange, ...patch } }))

  // subsidy eligibility check
  const [elig, setElig] = useState({ income: 1_000_000, india: true, qhei: true, technical: true, otherAid: false, apply: true })
  const eligible: Subsidy = !elig.india || elig.otherAid ? 'none'
    : elig.income <= 450_000 && elig.technical ? 'csis'
      : elig.income <= 800_000 && elig.qhei ? 'pmv' : 'none'
  const loanInp: LoanInput = { ...inp, subsidy: elig.apply ? eligible : 'none' }

  const [salary, setSalary] = useState(50_000)
  const [margin, setMargin] = useState(0)
  const [bankEmi, setBankEmi] = useState(0)
  const [tax, setTax] = useState<TaxInput>({ regime: 'new', claimant: 'student', studentSalary: 800_000, salaryGrowth: 8, parentIncome: 1_000_000, otherDeductions: 150_000 })
  const setT = <K extends keyof TaxInput>(k: K) => (v: TaxInput[K]) => setTax(p => ({ ...p, [k]: v }))
  const [offers, setOffers] = useState<Offer[]>([
    { name: 'Bank A', rate: 9.5, fee: 0 }, { name: 'Bank B', rate: 10.5, fee: 1 }, { name: 'NBFC C', rate: 12, fee: 1.5 },
  ])
  const [showTable, setShowTable] = useState(false)

  const res = useMemo(() => computeLoan(loanInp), [JSON.stringify(loanInp)]) // eslint-disable-line
  const tb = useMemo(() => taxBenefit(res, loanInp, tax), [res, tax]) // eslint-disable-line
  const variants = useMemo(() => {
    const pa = Math.max(2000, inp.extraMonthly || 5000)
    return {
      prepayAmt: pa,
      none: computeLoan({ ...loanInp, studyPlan: 'none', extraMonthly: 0 }),
      interest: computeLoan({ ...loanInp, studyPlan: 'interest', extraMonthly: 0 }),
      prepay: computeLoan({ ...loanInp, studyPlan: 'interest', extraMonthly: pa }),
      stress: [-1, 0, 1, 2].map(d => ({ d, r: computeLoan({ ...loanInp, annualRate: Math.max(0, inp.annualRate + d), rateChange: { ...inp.rateChange, enabled: false } }) })),
      offers: offers.map(o => computeLoan({ ...loanInp, annualRate: o.rate, processingFeePct: o.fee })),
    }
  }, [JSON.stringify(loanInp), offers]) // eslint-disable-line
  const bestOffer = Math.min(...variants.offers.map(r => r.totalPaid))

  const emiShare = salary > 0 ? (Math.max(res.emi, res.emiAfterReset) / salary) * 100 : 0
  const ratio = res.loanAmount > 0 ? res.totalPaid / res.loanAmount : 0
  const emiDiff = bankEmi > 0 ? ((bankEmi - res.emi) / res.emi) * 100 : 0
  const Y = Math.max(1, Math.round(inp.courseYears))
  const custom = Array.from({ length: Y }, (_, k) => inp.customYearly[k] ?? 0)

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 antialiased">
      <header className="bg-gradient-to-br from-blue-800 to-blue-950 text-white">
        <div className="mx-auto max-w-6xl px-5 py-12 sm:px-6 sm:py-16">
          <div className="flex items-center gap-2 text-sm font-semibold text-blue-200">
            <svg width="22" height="22" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#fff" /><path d="M8 20l6-8 4 5 6-9" stroke="#1d4ed8" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
            LoanClarity
          </div>
          <h1 className="mt-5 max-w-3xl text-[32px] font-extrabold leading-[1.1] tracking-tight text-balance sm:text-5xl">
            See what your education loan will <span className="text-amber-300">really</span> cost — before you sign.
          </h1>
          <p className="mt-5 max-w-2xl text-[15px] leading-relaxed text-blue-100/90 sm:text-base">
            Interest piles up while you study. Fees and GST hide in the fine print. Rates move. Subsidies go unclaimed.
            Enter the numbers from your sanction letter and see every rupee: EMI, total repayment, true yearly cost, subsidies and tax.
          </p>
          <div className="mt-7 flex flex-wrap gap-2 text-xs text-blue-100">
            <span className="rounded-full bg-white/10 px-3 py-1 ring-1 ring-white/15">Free · no sign-up</span>
            <span className="rounded-full bg-white/10 px-3 py-1 ring-1 ring-white/15">Nothing leaves your browser</span>
            <span className="rounded-full bg-white/10 px-3 py-1 ring-1 ring-white/15">Rules checked Dec 2026</span>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl gap-6 px-4 py-8 sm:px-6 sm:py-10 lg:grid-cols-[380px_1fr] lg:gap-8">
        {/* ================= inputs ================= */}
        <aside className="min-w-0 space-y-3 lg:sticky lg:top-6 lg:max-h-[calc(100vh-3rem)] lg:self-start lg:overflow-y-auto lg:pr-1 thin-scroll">
          <Step n={1} title="Your loan" defaultOpen summary={`${inrShort(res.loanAmount)} · ${inp.annualRate}%`}>
            <div className="space-y-6">
              <Segmented<Disbursal> label="How is the money released?" value={inp.disbursal} onChange={set('disbursal')}
                options={[{ v: 'upfront', t: 'All at once' }, { v: 'yearly', t: 'Yearly' }, { v: 'semester', t: 'Semester' }, { v: 'custom', t: 'My amounts' }]}
                hint="Interest is charged only on money already released." />
              {inp.disbursal === 'custom' ? (
                <div className="space-y-2 rounded-lg bg-slate-50 p-3">
                  {custom.map((v, k) => (
                    <Money key={k} label={`Year ${k + 1} release`} value={v}
                      onChange={nv => set('customYearly')(custom.map((x, j) => j === k ? nv : x))} />
                  ))}
                  <p className="text-xs font-semibold text-slate-700">Loan amount: {inr(custom.reduce((s, v) => s + v, 0))}</p>
                </div>
              ) : (
                <Field label="Loan amount" value={inp.principal} onChange={set('principal')} min={50_000} max={7_500_000} step={50_000} suffix="₹" hint={inrShort(inp.principal)} />
              )}
              <Field label="Interest rate" value={inp.annualRate} onChange={set('annualRate')} min={0} max={18} step={0.05} suffix="%/yr" hint="From your sanction letter." />
              <Segmented label="Rate type" value={inp.rateType} onChange={set('rateType')}
                options={[{ v: 'floating', t: 'Floating', d: 'Linked to EBLR/MCLR' }, { v: 'fixed', t: 'Fixed', d: 'Same rate throughout' }]} />
              <Field label="Course length" value={inp.courseYears} onChange={set('courseYears')} min={1} max={6} step={1} suffix="yrs" />
              <Field label="Grace period after course" value={inp.graceMonths} onChange={set('graceMonths')} min={0} max={24} step={1} suffix="mo" hint="Usually 12 months." />
              <Field label="Repayment period" value={inp.tenureYears} onChange={set('tenureYears')} min={1} max={15} step={1} suffix="yrs" hint="Up to 15 years after the moratorium under the IBA model scheme." />
              <Segmented<StudyPlan> label="While studying, will you pay the interest?" value={inp.studyPlan} onChange={set('studyPlan')}
                options={[{ v: 'none', t: 'No', d: 'Unpaid interest is added' }, { v: 'interest', t: 'Yes', d: 'Pay it every month' }]} />
              {inp.studyPlan === 'none' && (
                <Segmented<Compounding> label="How does your bank add unpaid interest?" value={inp.compounding} onChange={set('compounding')}
                  options={[{ v: 'simple', t: 'Simple', d: 'Added once, at the end' }, { v: 'quarterly', t: 'Quarterly', d: 'Compounds every 3 mo' }, { v: 'monthly', t: 'Monthly', d: 'Compounds monthly' }]}
                  hint="Check the sanction letter or ask the bank — this changes the total a lot." />
              )}
            </div>
          </Step>

          <Step n={2} title="Fees & charges" summary={`${inp.processingFeePct}% fee${inp.gstOnFee ? ' + GST' : ''}`}>
            <div className="space-y-4">
              <Field label="Processing fee" value={inp.processingFeePct} onChange={set('processingFeePct')} min={0} max={3} step={0.05} suffix="%" />
              <YesNo label="Add 18% GST on the fee" value={inp.gstOnFee} onChange={set('gstOnFee')} />
              <Money label="Other one-time charges" value={inp.otherCharges} onChange={set('otherCharges')} hint="Documentation, stamp duty, legal or valuation fees." />
              <Money label="Loan insurance premium" value={inp.insurance} onChange={set('insurance')} />
              {inp.insurance > 0 && <YesNo label="Insurance added to the loan (you pay interest on it)" value={inp.insuranceFinanced} onChange={set('insuranceFinanced')} />}
              <Money label="Margin money (your own share)" value={margin} onChange={setMargin} hint="Not a loan cost, but part of what the degree costs you." />
            </div>
          </Step>

          {inp.rateType === 'floating' && (
            <Step n={3} title="If the rate changes" summary={inp.rateChange.enabled ? `${inp.rateChange.newRate}% after ${inp.rateChange.afterYears} yrs` : 'Not modelled'}>
              <div className="space-y-4">
                <YesNo label="Model a rate change" value={inp.rateChange.enabled} onChange={v => setRC({ enabled: v })} />
                {inp.rateChange.enabled && <>
                  <Field label="Change happens after" value={inp.rateChange.afterYears} onChange={v => setRC({ afterYears: v })} min={0} max={20} step={0.5} suffix="yrs" hint="Counted from the first disbursal." />
                  <Field label="New rate" value={inp.rateChange.newRate} onChange={v => setRC({ newRate: v })} min={0} max={20} step={0.05} suffix="%/yr" />
                  <Segmented label="What does the bank change?" value={inp.rateChange.mode} onChange={v => setRC({ mode: v })}
                    options={[{ v: 'emi', t: 'EMI', d: 'Same end date' }, { v: 'tenure', t: 'Tenure', d: 'Same EMI, longer loan' }]} />
                </>}
              </div>
            </Step>
          )}

          <Step n={inp.rateType === 'floating' ? 4 : 3} title="Subsidy check" summary={eligible === 'csis' ? 'CSIS' : eligible === 'pmv' ? 'PM-Vidyalaxmi' : 'Not eligible'}>
            <div className="space-y-3">
              <Money label="Annual family income" value={elig.income} onChange={v => setElig(e => ({ ...e, income: v }))} />
              <YesNo label="Studying in India" value={elig.india} onChange={v => setElig(e => ({ ...e, india: v }))} />
              <YesNo label="Institution is on the PM-Vidyalaxmi list" value={elig.qhei} onChange={v => setElig(e => ({ ...e, qhei: v }))} />
              <YesNo label="Technical / professional course at an approved institution" value={elig.technical} onChange={v => setElig(e => ({ ...e, technical: v }))} />
              <YesNo label="Already getting another govt scholarship, subsidy or fee reimbursement" value={elig.otherAid} onChange={v => setElig(e => ({ ...e, otherAid: v }))} />
              <div className={`rounded-lg p-3 text-sm ${eligible === 'none' ? 'bg-slate-100 text-slate-700' : 'bg-emerald-50 text-emerald-900'}`}>
                {eligible === 'csis' && <><b>Likely eligible: PM-USP CSIS</b> — full interest during the moratorium on up to ₹10 lakh.</>}
                {eligible === 'pmv' && <><b>Likely eligible: PM-Vidyalaxmi</b> — 3% of the interest during the moratorium on up to ₹10 lakh. Limited to 1 lakh students a year, so approval isn't guaranteed.</>}
                {eligible === 'none' && <>Based on these answers, neither scheme applies.</>}
              </div>
              {eligible !== 'none' && <YesNo label="Include this subsidy in the numbers" value={elig.apply} onChange={v => setElig(e => ({ ...e, apply: v }))} />}
            </div>
          </Step>

          <Step n={inp.rateType === 'floating' ? 5 : 4} title="After you graduate" summary={`${inrShort(salary)}/mo`}>
            <div className="space-y-6">
              <Field label="Expected in-hand salary" value={salary} onChange={setSalary} min={10_000} max={300_000} step={5_000} suffix="₹/mo" />
              <Field label="Extra payment each month" value={inp.extraMonthly} onChange={set('extraMonthly')} min={0} max={50_000} step={1_000} suffix="₹" />
              {inp.rateType === 'fixed'
                ? <Field label="Prepayment charge" value={inp.prepayChargePct} onChange={set('prepayChargePct')} min={0} max={5} step={0.25} suffix="%" hint="Fixed-rate loans may charge this on extra payments — check your agreement." />
                : <p className="text-xs text-slate-500">Floating-rate loans to individuals sanctioned from 1 Jan 2026 can't have prepayment charges (RBI).</p>}
            </div>
          </Step>

          <Step n={inp.rateType === 'floating' ? 6 : 5} title="Tax" summary={tax.regime === 'new' ? 'New regime' : 'Old regime'}>
            <div className="space-y-4">
              <Segmented label="Tax regime of the borrower" value={tax.regime} onChange={setT('regime')}
                options={[{ v: 'new', t: 'New (default)', d: 'No deduction' }, { v: 'old', t: 'Old', d: 'Interest deductible' }]} />
              {tax.regime === 'old' && <>
                <Segmented label="Who is the borrower?" value={tax.claimant} onChange={setT('claimant')}
                  options={[{ v: 'student', t: 'Student' }, { v: 'parent', t: 'Parent' }]} hint="Only the person who took the loan can claim it." />
                {tax.claimant === 'student'
                  ? <>
                    <Money label="First-job gross salary (per year)" value={tax.studentSalary} onChange={setT('studentSalary')} />
                    <Field label="Yearly raise" value={tax.salaryGrowth} onChange={setT('salaryGrowth')} min={0} max={25} step={1} suffix="%" />
                  </>
                  : <Money label="Parent's gross income (per year)" value={tax.parentIncome} onChange={setT('parentIncome')} />}
                <Money label="Other old-regime deductions" value={tax.otherDeductions} onChange={setT('otherDeductions')} hint="e.g. Section 80C investments. Standard deduction of ₹50,000 is added for you." />
              </>}
            </div>
          </Step>

          <Step n={inp.rateType === 'floating' ? 7 : 6} title="Match your bank\u2019s EMI" summary={bankEmi ? inr(bankEmi) : 'Optional'}>
            <Money label="EMI on your sanction letter" value={bankEmi} onChange={setBankEmi} hint="Optional. We'll tell you if the numbers match." />
          </Step>
        </aside>

        {/* ================= results ================= */}
        <div id="results" className="min-w-0 scroll-mt-4 space-y-5">
          <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <div className="grid gap-6 p-6 sm:grid-cols-2 sm:p-7">
              <div>
                <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Monthly EMI</div>
                <div className="mt-1 text-4xl font-extrabold tabular-nums tracking-tight text-blue-700">{inr(res.emi)}</div>
                <div className="mt-1.5 text-sm text-slate-500">{res.emiAfterReset !== res.emi ? `then ${inr(res.emiAfterReset)} after the rate change` : `for ${res.repayMonths} months`}</div>
              </div>
              <div>
                <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Total you repay</div>
                <div className={`mt-1 text-4xl font-extrabold tabular-nums tracking-tight ${ratio > 1.8 ? 'text-rose-600' : 'text-slate-900'}`}>{inrShort(res.totalPaid)}</div>
                <div className="mt-1.5 text-sm text-slate-500">{ratio.toFixed(2)}× the {inrShort(res.loanAmount)} borrowed</div>
              </div>
            </div>
            <dl className="grid grid-cols-2 divide-slate-100 border-t border-slate-100 bg-slate-50/60 sm:grid-cols-4 sm:divide-x">
              {[
                { k: 'Cost of borrowing', v: inrShort(res.totalCostOfBorrowing), s: 'interest + all fees', c: 'text-rose-600' },
                { k: 'True yearly cost', v: `${res.effectiveAnnualRate.toFixed(2)}%`, s: `vs ${inp.annualRate}% quoted`, c: 'text-slate-900' },
                { k: 'EMI vs salary', v: `${emiShare.toFixed(0)}%`, s: emiShare > 30 ? 'above ~30% comfort' : 'within ~30% comfort', c: emiShare > 30 ? 'text-rose-600' : 'text-emerald-600' },
                { k: 'Degree costs you', v: inrShort(res.totalPaid + margin - tb.total), s: `repayments${margin ? ' + margin' : ''}${tb.total ? ' − tax' : ''}`, c: 'text-slate-900' },
              ].map(x => (
                <div key={x.k} className="px-5 py-4 sm:px-6">
                  <dt className="text-[11px] font-medium uppercase tracking-wider text-slate-500">{x.k}</dt>
                  <dd className={`mt-1 text-lg font-bold tabular-nums ${x.c}`}>{x.v}</dd>
                  <dd className="text-xs text-slate-500">{x.s}</dd>
                </div>
              ))}
            </dl>
          </section>

          {res.emiTooLow && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-900">
              With this rate rise, the old EMI would no longer cover the monthly interest. Banks then raise the EMI, so we did too.
            </div>
          )}

          {bankEmi > 0 && (
            <div className={`rounded-2xl border px-5 py-4 text-sm leading-relaxed ${Math.abs(emiDiff) <= 0.5 ? 'border-emerald-300 bg-emerald-50 text-emerald-900' : 'border-amber-300 bg-amber-50 text-amber-900'}`}>
              {Math.abs(emiDiff) <= 0.5
                ? <>✔ Matches your sanction letter ({inr(bankEmi)} vs {inr(res.emi)}). Your inputs describe this loan correctly.</>
                : <>Your bank's EMI is {emiDiff > 0 ? 'higher' : 'lower'} by {Math.abs(emiDiff).toFixed(1)}% ({inr(bankEmi)} vs {inr(res.emi)}). Usually this means one input differs:
                  how unpaid interest is added (try Quarterly/Monthly), how money is released, the grace period, insurance added to the loan, or the tenure. Adjust until they match.</>}
            </div>
          )}

          <Card title="While you study">
            <div className="grid gap-3 sm:grid-cols-3">
              <Stat label="Interest that builds up" value={inrShort(res.moratoriumInterestGross)} sub={`over ${res.moratoriumMonths} months`} />
              <Stat label="Covered by subsidy" value={inrShort(res.subsidyAmount)} tone={res.subsidyAmount > 0 ? 'good' : 'default'} sub={res.subsidyAmount > 0 ? 'if your application is approved' : 'see Subsidy check'} />
              {inp.studyPlan === 'none'
                ? <Stat label="Added to your loan" value={inrShort(res.capitalised)} tone="bad" sub={`EMIs start on ${inrShort(res.repayPrincipal)}`} />
                : <Stat label="You pay while studying" value={inr(res.paidDuringStudy / Math.max(1, res.moratoriumMonths))} sub="average per month" tone="good" />}
            </div>
            <div className="mt-5">
              <BalanceChart rows={res.schedule} principal={res.loanAmount} />
              <p className="mt-1 text-xs text-slate-500">Outstanding balance over time. Shaded = course + grace period.</p>
            </div>
          </Card>

          <Card title="Three ways to repay the same loan">
            <div className="grid gap-3 md:grid-cols-3">
              {[
                { t: 'Pay nothing while studying', r: variants.none, d: 'Unpaid interest is added to the loan.' },
                { t: 'Pay the interest while studying', r: variants.interest, d: 'Stops the loan from growing.' },
                { t: `Interest + ${inr(variants.prepayAmt)}/mo extra`, r: variants.prepay, d: 'Extra payment once EMIs start.' },
              ].map((s, i) => {
                const saving = variants.none.totalPaid - s.r.totalPaid
                return (
                  <div key={i} className={`rounded-xl p-5 ring-1 ${i === 2 ? 'bg-emerald-50/70 ring-emerald-200' : 'bg-slate-50 ring-slate-100'}`}>
                    <div className="text-sm font-semibold text-slate-900">{s.t}</div>
                    <div className="mt-2 text-2xl font-bold tabular-nums tracking-tight">{inrShort(s.r.totalPaid)}</div>
                    <div className="text-xs text-slate-500">EMI {inr(s.r.emi)} · {(s.r.repayMonths / 12).toFixed(1)} yrs</div>
                    {saving > 1 && <div className="mt-2 text-sm font-semibold text-emerald-700">You save {inrShort(saving)}</div>}
                    <p className="mt-2 text-xs text-slate-600">{s.d}</p>
                  </div>
                )
              })}
            </div>
            {tax.regime === 'old' && tax.claimant === 'student' && inp.studyPlan === 'interest' && tb.wastedYears > 0 && (
              <p className="mt-3 rounded-lg bg-amber-50 p-3 text-xs text-amber-900">
                Tax catch: the 8-year deduction starts the year you first pay interest. Paying during study uses up {tb.wastedYears} of those years while you have no income.
              </p>
            )}
          </Card>

          <Card title="If interest rates move" note="Same loan, rate changed for the whole period. Floating rates follow the bank's benchmark.">
            <div className="overflow-x-auto">
              <table className="tbl w-full min-w-[420px] text-sm">
                <thead><tr className="text-left text-xs uppercase text-slate-500"><th className="pb-2">Rate</th><th className="pb-2 text-right">EMI</th><th className="pb-2 text-right">Total repaid</th><th className="pb-2 text-right">Change</th></tr></thead>
                <tbody>
                  {variants.stress.map(({ d, r }) => (
                    <tr key={d} className={`border-t border-slate-100 ${d === 0 ? 'font-semibold' : ''}`}>
                      <td className="py-2">{(inp.annualRate + d).toFixed(2)}% {d === 0 ? '(yours)' : d > 0 ? `(+${d}%)` : `(${d}%)`}</td>
                      <td className="py-2 text-right">{inr(r.emi)}</td>
                      <td className="py-2 text-right">{inrShort(r.totalPaid)}</td>
                      <td className={`py-2 text-right ${d > 0 ? 'text-rose-600' : d < 0 ? 'text-emerald-700' : ''}`}>
                        {d === 0 ? '—' : (r.totalPaid >= variants.stress[1].r.totalPaid ? '+' : '−') + inrShort(Math.abs(r.totalPaid - variants.stress[1].r.totalPaid))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card title="Compare loan offers" note="Ranked by the total you'd repay, using all your other inputs.">
            <div className="overflow-x-auto">
              <table className="tbl w-full min-w-[520px] text-sm">
                <thead><tr className="text-left text-xs uppercase text-slate-500">
                  <th className="pb-2">Lender</th><th className="pb-2">Rate %</th><th className="pb-2">Fee %</th><th className="pb-2 text-right">True cost</th><th className="pb-2 text-right">Total repaid</th>
                </tr></thead>
                <tbody>
                  {offers.map((o, i) => {
                    const rr = variants.offers[i]
                    const upd = (patch: Partial<Offer>) => setOffers(arr => arr.map((x, j) => j === i ? { ...x, ...patch } : x))
                    return (
                      <tr key={i} className="border-t border-slate-100">
                        <td className="py-2 pr-2"><input value={o.name} onChange={e => upd({ name: e.target.value })} className="cell-input w-24" /></td>
                        <td className="py-2 pr-2"><input type="number" step="0.05" value={o.rate} onChange={e => upd({ rate: Number(e.target.value) || 0 })} className="cell-input w-20" /></td>
                        <td className="py-2 pr-2"><input type="number" step="0.25" value={o.fee} onChange={e => upd({ fee: Number(e.target.value) || 0 })} className="cell-input w-20" /></td>
                        <td className="py-2 text-right">{rr.effectiveAnnualRate.toFixed(2)}%</td>
                        <td className="py-2 text-right font-semibold">
                          {inrShort(rr.totalPaid)}
                          {rr.totalPaid === bestOffer
                            ? <span className="ml-2 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">CHEAPEST</span>
                            : <span className="ml-2 text-xs font-normal text-rose-600">+{inrShort(rr.totalPaid - bestOffer)}</span>}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </Card>

          <Card title="Tax benefit on interest">
            {tax.regime === 'new' ? (
              <p className="text-sm text-slate-700">Under the <b>new regime</b> (the default), education-loan interest is <b>not deductible</b>. Switch to “Old” in the Tax step to see the year-by-year saving.
                Whether the old regime is better overall depends on all your deductions — compare both before you file.</p>
            ) : (
              <>
                <p className="text-sm text-slate-700">Estimated tax saved over the 8 deduction years: <b className="text-emerald-700">{inrShort(tb.total)}</b></p>
                <div className="mt-3 overflow-x-auto">
                  <table className="tbl w-full min-w-[420px] text-sm">
                    <thead><tr className="text-left text-xs uppercase text-slate-500"><th className="pb-2">Year</th><th className="pb-2 text-right">Interest paid</th><th className="pb-2 text-right">Income</th><th className="pb-2 text-right">Tax saved</th></tr></thead>
                    <tbody>{tb.years.map(y => (
                      <tr key={y.year} className="border-t border-slate-100">
                        <td className="py-1.5">Year {y.year}</td><td className="py-1.5 text-right">{inr(y.interest)}</td>
                        <td className="py-1.5 text-right">{y.income > 0 ? inrShort(y.income) : '—'}</td>
                        <td className={`py-1.5 text-right ${y.saving < 1 ? 'text-slate-400' : 'font-semibold text-emerald-700'}`}>{inr(y.saving)}</td>
                      </tr>))}</tbody>
                  </table>
                </div>
              </>
            )}
            <p className="mt-3 text-xs text-slate-500">
              Rules used: Section 129 of the Income-tax Act 2025 (was 80E) — interest only, no cap, 8 years from the year interest payment starts, old regime only.
              Old-regime slabs 0 / 5 / 20 / 30%, ₹50,000 standard deduction, ₹12,500 rebate up to ₹5 lakh, 4% cess. Assumes the borrower is under 60 with income under ₹50 lakh (no surcharge).
            </p>
          </Card>

          <Card title="Year-by-year schedule">
            <button type="button" onClick={() => setShowTable(s => !s)} className="text-sm font-semibold text-blue-700 underline">
              {showTable ? 'Hide' : 'Show'} the full schedule ({res.yearly.length} years)
            </button>
            {showTable && (
              <div className="mt-3 overflow-x-auto">
                <table className="tbl w-full min-w-[480px] text-sm">
                  <thead><tr className="text-left text-xs uppercase text-slate-500"><th className="pb-2">Year</th><th className="pb-2 text-right">You paid</th><th className="pb-2 text-right">Interest</th><th className="pb-2 text-right">Principal</th><th className="pb-2 text-right">Balance at end</th></tr></thead>
                  <tbody>{res.yearly.map(y => (
                    <tr key={y.year} className="border-t border-slate-100">
                      <td className="py-1.5">{y.year}</td><td className="py-1.5 text-right">{inr(y.paid)}</td><td className="py-1.5 text-right">{inr(y.interest)}</td>
                      <td className="py-1.5 text-right">{inr(y.principal)}</td><td className="py-1.5 text-right font-semibold">{inr(y.closing)}</td>
                    </tr>))}</tbody>
                </table>
                <p className="mt-2 text-xs text-slate-500">One-time fees ({inr(res.upfrontCosts)}) are paid at the start and not shown in year 1.</p>
              </div>
            )}
          </Card>

          <Card title="Government schemes">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-xl bg-slate-50 p-5 ring-1 ring-slate-100">
                <div className="font-semibold">PM-Vidyalaxmi</div>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700">
                  <li>Students admitted to listed quality higher-education institutions (QHEIs).</li>
                  <li>3% interest subvention on loans up to ₹10 lakh during the moratorium, family income up to ₹8 lakh.</li>
                  <li>1 lakh students a year; not with other government scholarships or subsidies.</li>
                  <li>75% credit guarantee on loans up to ₹7.5 lakh, any income.</li>
                </ul>
                <a className="mt-3 inline-block text-sm font-semibold text-blue-700 underline" href="https://www.myscheme.gov.in/schemes/pmvs" target="_blank" rel="noreferrer">Official scheme page →</a>
              </div>
              <div className="rounded-xl bg-slate-50 p-5 ring-1 ring-slate-100">
                <div className="font-semibold">PM-USP CSIS</div>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700">
                  <li>Full interest during the moratorium on loans up to ₹10 lakh.</li>
                  <li>Family income up to ₹4.5 lakh, technical or professional course at an approved institution.</li>
                  <li>Apply through your bank — it isn't automatic.</li>
                </ul>
                <a className="mt-3 inline-block text-sm font-semibold text-blue-700 underline" href="https://www.pmindia.gov.in/en/news_updates/cabinet-approves-pm-vidyalaxmi-scheme-to-provide-financial-support-to-meritorious-students-so-that-financial-constraints-do-not-prevent-any-youth-of-india-from-pursuing-quality-higher-education/" target="_blank" rel="noreferrer">Government announcement →</a>
              </div>
            </div>
          </Card>

          <Card title="How accurate is this?">
            <ul className="space-y-2 text-sm leading-relaxed text-slate-700">
              <li>✔ Covers: release schedule, simple / quarterly / monthly compounding, subsidies with their ₹10 lakh cap, fees + GST, insurance, rate changes, prepayment and its charges, and tax year by year.</li>
              <li>✔ Use “Match your bank’s EMI”: when the EMI matches your sanction letter, the rest of the numbers describe your loan.</li>
              <li>• Banks work out interest daily, so expect differences of a few rupees a month from rounding and month lengths.</li>
              <li>• Future rate changes and subsidy approval can't be known in advance — the tool shows each scenario instead of guessing.</li>
              <li>• Estimates, not financial or tax advice. Your loan agreement is the final word.</li>
            </ul>
          </Card>
        </div>
      </main>

      <a href="#results" className="fixed inset-x-3 bottom-3 z-10 flex items-center justify-between rounded-2xl bg-slate-900/95 px-5 py-3 text-white shadow-xl ring-1 ring-white/10 backdrop-blur lg:hidden">
        <span className="text-xs">EMI <b className="text-base">{inr(res.emi)}</b></span>
        <span className="text-xs">Total <b className="text-base">{inrShort(res.totalPaid)}</b></span>
        <span className="text-xs font-semibold text-amber-300">Results ↓</span>
      </a>

      <footer className="pb-20 lg:pb-0 border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap justify-between gap-2 px-5 py-8 text-xs text-slate-500 sm:px-6">
          <span>Built by Kallepally Joy Prajwith · Your inputs never leave this page.</span>
          <a className="underline" href="https://github.com/J0yprajwith/loanclarity" target="_blank" rel="noreferrer">Source on GitHub</a>
        </div>
      </footer>
    </div>
  )
}
