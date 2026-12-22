import { useEffect, useMemo, useRef, useState } from 'react'
import { computeLoan, type LoanInput } from './engine/loan.ts'
import { checkSubsidy } from './engine/subsidy.ts'
import { taxBenefit } from './engine/tax.ts'
import { explainEmi, maxAffordable, moves } from './engine/advice.ts'
import { inr, inrWords, span } from './engine/format.ts'
import type { Offer, State } from './state.ts'
import { Check, Fold, Num, Pick, Row, Section } from './ui/controls.tsx'
import { DebtChart } from './ui/DebtChart.tsx'

const compWords = { simple: 'Simple', quarterly: 'Quarterly', monthly: 'Monthly' } as const
const schemeName = { csis: 'PM-USP CSIS', pmv: 'PM-Vidyalaxmi', none: 'None' } as const

export function Plan({ s, set, notify }: { s: State; set: (f: (s: State) => State) => void; notify: (text: string, undo?: () => void) => void }) {
  const L = s.loan
  const loan = (patch: Partial<State['loan']>) => set(p => ({ ...p, loan: { ...p.loan, ...patch } }))
  const elig = (patch: Partial<State['elig']>) => set(p => ({ ...p, elig: { ...p.elig, ...patch } }))
  const tax = (patch: Partial<State['tax']>) => set(p => ({ ...p, tax: { ...p.tax, ...patch } }))
  const rc = (patch: Partial<LoanInput['rateChange']>) => loan({ rateChange: { ...L.rateChange, ...patch } })

  const sub = checkSubsidy(s.elig)
  const inp: LoanInput = useMemo(() => ({ ...s.loan, subsidy: s.applySubsidy ? sub.scheme : 'none' }), [s.loan, s.applySubsidy, sub.scheme])
  const res = useMemo(() => computeLoan(inp), [inp])
  const ranked = useMemo(() => moves(inp, res), [inp, res])
  const tb = useMemo(() => taxBenefit(res, inp.courseYears, s.tax), [res, inp.courseYears, s.tax])
  const safe = useMemo(() => maxAffordable(inp, s.salary, s.share), [inp, s.salary, s.share])
  const late = useMemo(() => computeLoan({ ...inp, graceMonths: inp.graceMonths + 6 }), [inp])
  const stress = useMemo(() => [-1, 0, 1, 2].map(d => ({ d, r: computeLoan({ ...inp, annualRate: Math.max(0, inp.annualRate + d), rateChange: { ...inp.rateChange, enabled: false } }) })), [inp])
  const offers = useMemo(() => s.offers.map(o => computeLoan({ ...inp, annualRate: o.rate, processingFeePct: o.fee, otherCharges: o.other, compounding: o.compounding, insurance: 0 })), [inp, s.offers])
  const matches = useMemo(() => s.bankEmi > 0 && Math.abs(s.bankEmi / res.emi - 1) > 0.005 ? explainEmi(inp, s.bankEmi) : [], [inp, s.bankEmi, res.emi])

  const peak = Math.max(res.emi, res.emiAfterReset)
  const fits = peak <= s.salary * s.share
  const studyInterest = res.paidDuringStudy + res.capitalised
  const feesTotal = res.upfrontCosts + res.prepayCharges + (inp.insuranceFinanced ? inp.insurance : 0)
  const parts = [
    { k: 'Money you borrowed', v: res.loanAmount, c: 'own' },
    { k: 'Interest from while you study', v: studyInterest, c: 'cost' },
    { k: 'Interest while you pay EMIs', v: res.repayInterest, c: 'cost2' },
    { k: 'Fees, GST and insurance', v: feesTotal, c: 'fees' },
  ].filter(p => p.v > 0.5)
  const crossing = res.schedule.find(r => r.phase === 'repay' && r.balance <= r.borrowed)
  const aboveFor = crossing && res.capitalised > 1 ? crossing.month : 0
  const cheapest = Math.min(...offers.map(o => o.totalPaid))
  const offer = (i: number, patch: Partial<Offer>) => set(p => ({ ...p, offers: p.offers.map((o, j) => j === i ? { ...o, ...patch } : o) }))
  const apply = (title: string, patch: Partial<LoanInput>) => {
    const before = s.loan
    loan(patch)
    const next = computeLoan({ ...inp, ...patch })
    notify(`${title}. You’d now pay back ${inrWords(next.totalPaid)}.`, () => set(p => ({ ...p, loan: before })))
  }
  const years = Math.round(L.courseYears)
  const [open, setOpen] = useState(false)
  const answer = useRef<HTMLDivElement>(null)
  const [past, setPast] = useState(false)
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setPast(!e.isIntersecting && e.boundingClientRect.top < 0))
    io.observe(answer.current!)
    return () => io.disconnect()
  }, [])

  const csv = () => {
    const lines = [['Month', 'Stage', 'Balance owed'], ...res.schedule.map(r => [r.month, r.phase === 'study' ? 'Before EMIs' : 'EMI', r.balance.toFixed(2)])]
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([lines.map(l => l.join(',')).join('\n')], { type: 'text/csv' }))
    a.download = 'loanclarity-schedule.csv'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }

  return (
    <>
      <div className={past ? 'mini shown' : 'mini'} aria-hidden="true"><p><span>You’ll pay back <b>{inrWords(res.totalPaid)}</b></span><span>EMI <b>{inr(res.emi)}</b></span></p></div>
      <div className="top">
        <h1>What will this education loan really cost?</h1>
        <p className="sentence">
          I’m borrowing <span className="nb">₹{L.disbursal === 'custom'
            ? <b className="fixed-num">{Math.round(res.loanAmount).toLocaleString('en-IN')}</b>
            : <Num label="Loan amount in rupees" k="principal" value={L.principal} onChange={v => loan({ principal: v })} />}</span>{' '}
          at <span className="nb"><Num label="Interest rate, percent a year" k="annualRate" value={L.annualRate} onChange={v => loan({ annualRate: v })} />%</span>{' '}
          for a <span className="nb"><Num label="Course length in years" k="courseYears" value={L.courseYears} onChange={v => loan({ courseYears: v })} />-year</span> course,
          and repaying it over <span className="nb"><Num label="Repayment period in years" k="tenureYears" value={L.tenureYears} onChange={v => loan({ tenureYears: v })} /> years</span>.
        </p>

        <div className="answer" aria-live="polite" ref={answer}>
          <p className="answer-total">You’ll pay back <strong>{inrWords(res.totalPaid)}</strong></p>
          <p className="answer-rest">
            That is <b className="cost">{inrWords(res.totalCostOfBorrowing)}</b> on top of the {inrWords(res.loanAmount)} you borrow.
            The EMI is <b>{inr(res.emi)}</b> a month, starting {span(res.moratoriumMonths)} after the first release and lasting {span(res.repayMonths)}.
            {Math.abs(res.emiAfterReset - res.emi) > 1 && <> After the rate change it becomes <b>{inr(res.emiAfterReset)}</b>.</>}
          </p>
        </div>

        <DebtChart res={res} courseYears={L.courseYears} />
        {aboveFor > 0 && <p className="note">You owe more than you were given until {span(aboveFor)} in, because interest builds up before the first EMI.</p>}
        {res.emiTooLow && <p className="note warn">At the new rate, the old EMI would not even cover the interest. The bank would raise it, so this plan does too.</p>}
      </div>

      <div className="columns">
        <aside className="terms" aria-label="Loan terms">
          <h2>Match it to your loan</h2>
          <p className="intro">Typical terms are filled in. Change what your sanction letter says differently.</p>

          <Fold title="While you study" open now={L.studyPlan === 'none' ? 'No payments' : L.studyPlan === 'interest' ? 'Paying interest' : `${inr(L.partialMonthly)} a month`}>
            <Pick label="What will you pay before EMIs start?" value={L.studyPlan} onChange={v => loan({ studyPlan: v })}
              options={[{ v: 'none', t: 'Nothing' }, { v: 'partial', t: 'A fixed amount' }, { v: 'interest', t: 'All the interest' }]} />
            {L.studyPlan === 'partial' && <Row label="Amount" before="₹" after="a month" value={L.partialMonthly} onChange={v => loan({ partialMonthly: v })} />}
            {L.studyPlan === 'interest' && <Pick label="Does the bank lower the rate by 1% for this?" value={L.serviceConcession} onChange={v => loan({ serviceConcession: v })}
              options={[{ v: 'none', t: 'No, or not sure' }, { v: 'study', t: 'Yes, until EMIs start' }, { v: 'full', t: 'Yes, for the whole loan', d: 'SBI’s stated policy' }]} hint="You lose it if you miss a payment. Get it in writing." />}
            {L.studyPlan !== 'interest' && <Pick label="How is unpaid interest added?" value={L.compounding} onChange={v => loan({ compounding: v })}
              options={[{ v: 'simple', t: 'Once, at the end', d: 'Usual at public banks' }, { v: 'quarterly', t: 'Every quarter' }, { v: 'monthly', t: 'Every month' }]}
              hint="Ask the bank: “Is moratorium interest simple or compounded?”" />}
            <Row label="Grace period after the course" after="months" k="graceMonths" value={L.graceMonths} onChange={v => loan({ graceMonths: v })} />
          </Fold>

          <Fold title="How the money is released" now={{ upfront: 'All at once', yearly: 'Yearly', semester: 'Each semester', custom: 'Your amounts' }[L.disbursal]}>
            <Pick label="Released" value={L.disbursal} onChange={v => loan({ disbursal: v })}
              options={[{ v: 'upfront', t: 'All at once' }, { v: 'yearly', t: 'Equal parts, yearly' }, { v: 'semester', t: 'Equal parts, each semester' }, { v: 'custom', t: 'I’ll enter each year' }]}
              hint="You pay interest only on money already released." />
            {L.disbursal === 'custom' && Array.from({ length: years }, (_, i) => (
              <Row key={i} label={`Year ${i + 1}`} before="₹" value={L.customYearly[i] ?? 0} onChange={v => loan({ customYearly: Array.from({ length: 6 }, (_, j) => j === i ? v : L.customYearly[j] ?? 0) })} />
            ))}
          </Fold>

          <Fold title="Interest rate" now={L.rateType === 'fixed' ? 'Fixed' : L.rateChange.enabled ? `Changes to ${L.rateChange.newRate}%` : 'Floating'}>
            <Pick label="Rate type" value={L.rateType} onChange={v => loan({ rateType: v })}
              options={[{ v: 'floating', t: 'Floating', d: 'Moves with the bank’s benchmark' }, { v: 'fixed', t: 'Fixed' }]} />
            <Check label="Borrower is a woman and gets 0.5% off" hint="Offered by many public banks. Leave it off if your quoted rate already includes it." value={L.femaleConcession} onChange={v => loan({ femaleConcession: v })} />
            {L.rateType === 'floating' && <>
              <Check label="Plan for a rate change" value={L.rateChange.enabled} onChange={v => rc({ enabled: v })} />
              {L.rateChange.enabled && <>
                <Row label="New rate" after="%" k="newRate" value={L.rateChange.newRate} onChange={v => rc({ newRate: v })} />
                <Row label="Changes after" after="years" k="afterYears" value={L.rateChange.afterYears} onChange={v => rc({ afterYears: v })} hint="Counted from the first release of money." />
                <Pick label="What moves?" value={L.rateChange.mode} onChange={v => rc({ mode: v })} options={[{ v: 'emi', t: 'The EMI' }, { v: 'tenure', t: 'The end date' }]} />
              </>}
            </>}
          </Fold>

          <Fold title="Fees and insurance" now={feesTotal > 0 ? inr(feesTotal) : 'None'}>
            <Row label="Processing fee" after="%" k="processingFeePct" value={L.processingFeePct} onChange={v => loan({ processingFeePct: v })} />
            <Check label="Add 18% GST to the fee" value={L.gstOnFee} onChange={v => loan({ gstOnFee: v })} />
            <Row label="Other one-time charges" before="₹" value={L.otherCharges} onChange={v => loan({ otherCharges: v })} hint="Documents, stamp duty, legal or valuation fees." />
            <Row label="Loan insurance premium" before="₹" value={L.insurance} onChange={v => loan({ insurance: v })} />
            {L.insurance > 0 && <Check label="Premium is added to the loan" hint="Then you pay interest on it too." value={L.insuranceFinanced} onChange={v => loan({ insuranceFinanced: v })} />}
          </Fold>

          <Fold title="Government subsidy" now={sub.scheme === 'none' ? 'Not eligible' : schemeName[sub.scheme]}>
            <Row label="Family income a year" before="₹" value={s.elig.income} onChange={v => elig({ income: v })} />
            <Check label="Studying in India" value={s.elig.india} onChange={v => elig({ india: v })} />
            <Check label="Technical or professional course, accredited" hint="NAAC or NBA accredited, or approved by its regulator." value={s.elig.technical} onChange={v => elig({ technical: v })} />
            <Check label="Admitted on merit to a listed institution" hint={<>Not management or NRI quota. <a href="https://pmvidyalaxmi.co.in/" target="_blank" rel="noreferrer">See the official list</a></>} value={s.elig.qhei} onChange={v => elig({ qhei: v })} />
            <Check label="Already getting a scholarship or fee reimbursement" value={s.elig.otherAid} onChange={v => elig({ otherAid: v })} />
            <Check label="Used the interest subsidy for an earlier degree" value={s.elig.usedBefore} onChange={v => elig({ usedBefore: v })} />
            <div className={`verdict ${sub.scheme === 'none' ? '' : 'good'}`} aria-live="polite">
              <b>{sub.scheme === 'none' ? 'You don’t seem eligible' : `You may qualify for ${schemeName[sub.scheme]}`}</b>
              <p>{sub.reason}</p>
              {sub.scheme !== 'none' && <Check label={`Count it in the numbers${s.applySubsidy ? `: saves ${inrWords(res.subsidyAmount)} of interest while studying` : ''}`} value={s.applySubsidy} onChange={v => set(p => ({ ...p, applySubsidy: v }))} />}
            </div>
          </Fold>

          <Fold title="Paying extra" now={L.extraMonthly || L.yearlyLump ? [L.extraMonthly && `${inr(L.extraMonthly)} a month`, L.yearlyLump && `${inr(L.yearlyLump)} a year`].filter(Boolean).join(', ') : 'No'}>
            <Row label="On top of the EMI" before="₹" after="a month" value={L.extraMonthly} onChange={v => loan({ extraMonthly: v })} />
            <Row label="Once a year" before="₹" after="a year" value={L.yearlyLump} onChange={v => loan({ yearlyLump: v })} />
            {L.rateType === 'fixed'
              ? <Row label="Charge on extra payments" after="%" k="prepayChargePct" value={L.prepayChargePct} onChange={v => loan({ prepayChargePct: v })} hint="Fixed-rate loans can have this. Check your agreement." />
              : <p className="hint">Banks can’t charge you for paying a floating-rate education loan early, under RBI rules.</p>}
          </Fold>

          <Fold title="Check against the bank" now={s.bankEmi ? inr(s.bankEmi) : 'Optional'}>
            <Row label="EMI on your sanction letter" before="₹" value={s.bankEmi} onChange={v => set(p => ({ ...p, bankEmi: v }))} />
            {s.bankEmi > 0 && (Math.abs(s.bankEmi / res.emi - 1) <= 0.005
              ? <div className="verdict good"><b>It matches</b><p>These terms describe your loan, so you can rely on the rest of the page.</p></div>
              : <div className="verdict">
                <b>The bank’s EMI is {inr(Math.abs(s.bankEmi - res.emi))} {s.bankEmi > res.emi ? 'higher' : 'lower'}</b>
                {matches.length ? <>
                  <p>These terms would explain it:</p>
                  {matches.map(m => <button key={m.label} className="link" onClick={() => apply(m.label, m.patch)}>{m.label[0].toUpperCase() + m.label.slice(1)}</button>)}
                </> : <p>No usual difference in terms explains it. Check the loan amount, rate and repayment period, then ask the bank for its calculation in writing.</p>}
              </div>)}
          </Fold>
        </aside>

        <div className="results">
          <Section title="Ways to pay less" intro="Each one on its own, compared with your plan above. Try one and the whole page updates.">
            {ranked.length ? <ul className="moves">
              {ranked.map(m => (
                <li key={m.id}>
                  <span className="move-text"><b>{m.title}</b><small>{m.cost}</small></span>
                  <span className="move-saves">Saves <b>{inrWords(m.saves)}</b></span>
                  <button className="btn small" onClick={() => apply(m.title, m.patch)} aria-label={`Try it: ${m.title}`}>Try it</button>
                </li>
              ))}
            </ul> : <p>There is little left to save on this plan.</p>}
          </Section>

          <Section title="Where the money goes">
            <div className="bar" aria-hidden="true">{parts.map(p => <i key={p.k} className={p.c} style={{ flexGrow: p.v }} />)}</div>
            <dl className="ledger">
              {parts.map(p => <div key={p.k}><dt><i className={`key ${p.c}`} />{p.k}</dt><dd>{inr(p.v)}</dd></div>)}
              <div className="sum"><dt>Total you pay</dt><dd>{inr(res.totalPaid)}</dd></div>
              {res.subsidyAmount > 0.5 && <div><dt>Interest the government pays for you</dt><dd>{inr(res.subsidyAmount)}</dd></div>}
              <div><dt>True yearly cost, with fees counted<small>{res.effectiveAnnualRate < inp.annualRate
                ? 'Below the quoted rate, because simple interest or a subsidy makes the study years cheaper.'
                : 'Use this figure, not the quoted rate, to compare lenders.'}</small></dt><dd>{res.effectiveAnnualRate.toFixed(2)}%</dd></div>
            </dl>
          </Section>

          <Section title="Can your first salary carry it?">
            <p className="sentence small-sentence">
              I expect to take home <span className="nb">₹<Num label="Monthly take-home pay in rupees" min={1000} value={s.salary} onChange={v => set(p => ({ ...p, salary: v }))} /></span> a month,
              and want the EMI to stay under <span className="nb"><Num label="Share of pay for the EMI, percent" min={10} max={60} value={Math.round(s.share * 100)} onChange={v => set(p => ({ ...p, share: v / 100 }))} />%</span> of it.
            </p>
            <p className={`headline ${fits ? 'good' : 'bad'}`}>{fits ? 'Yes.' : 'Not comfortably.'} The EMI would take {Math.round(peak / s.salary * 100)}% of your pay.</p>
            <dl className="ledger">
              <div><dt>Take-home pay you’d need</dt><dd>{inr(Math.ceil(peak / s.share / 500) * 500)} a month</dd></div>
              <div><dt>Largest loan that fits this pay</dt><dd>{inrWords(safe)}</dd></div>
              <div><dt>If the job comes 6 months late and the bank extends the grace period</dt><dd>EMI {inr(late.emi)}<small>{inrWords(late.totalPaid - res.totalPaid)} more in total</small></dd></div>
            </dl>
          </Section>

          <Section title="Compare offers" intro="Enter what each lender quoted. Put any insurance premium under other charges. Everything else uses your plan above.">
            <div className="offers">
              {s.offers.map((o, i) => {
                const r = offers[i], best = s.offers.length > 1 && r.totalPaid <= cheapest + 0.5
                return (
                  <article key={i} className={best ? 'offer best' : 'offer'}>
                    <header><input className="offer-name" value={o.name} maxLength={40} aria-label={`Name of offer ${i + 1}`} onChange={e => offer(i, { name: e.target.value })} />
                      {s.offers.length > 1 && <button className="link" aria-label={`Remove ${o.name}`} onClick={() => { const before = s.offers; set(p => ({ ...p, offers: p.offers.filter((_, j) => j !== i) })); notify(`Removed ${o.name}`, () => set(p => ({ ...p, offers: before }))) }}>Remove</button>}</header>
                    <Row label="Rate" after="%" k="rate" value={o.rate} onChange={v => offer(i, { rate: v })} />
                    <Row label="Processing fee" after="%" k="fee" value={o.fee} onChange={v => offer(i, { fee: v })} />
                    <Row label="Other charges" before="₹" value={o.other} onChange={v => offer(i, { other: v })} />
                    <div className="row"><div className="row-line"><label htmlFor={`oc${i}`}>Unpaid interest</label>
                      <select id={`oc${i}`} value={o.compounding} onChange={e => offer(i, { compounding: e.target.value as Offer['compounding'] })}>
                        {Object.entries(compWords).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                      </select></div></div>
                    <p className="offer-total"><b>{inrWords(r.totalPaid)}</b><span>{best ? 'Cheapest' : `${inrWords(r.totalPaid - cheapest)} more`}</span></p>
                    <p className="hint">EMI {inr(r.emi)}, true cost {r.effectiveAnnualRate.toFixed(2)}% a year</p>
                  </article>
                )
              })}
            </div>
            {s.offers.length < 5 && <button className="btn" onClick={() => set(p => ({ ...p, offers: [...p.offers, { name: `Offer ${'ABCDE'[p.offers.length]}`, rate: L.annualRate, fee: L.processingFeePct, other: 0, compounding: L.compounding }] }))}>Add an offer</button>}
          </Section>

          {L.rateType === 'floating' && <Section title="If interest rates move" intro="A floating rate can change many times over a loan this long. This is the same loan with a different rate throughout.">
            <div className="scroll" tabIndex={0}><table>
              <thead><tr><th scope="col">Rate</th><th scope="col">EMI</th><th scope="col">Total</th><th scope="col">Difference</th></tr></thead>
              <tbody>{stress.map(({ d, r }) => {
                const diff = r.totalPaid - stress[1].r.totalPaid
                return <tr key={d} className={d === 0 ? 'now' : ''}><th scope="row">{+(Math.max(0, inp.annualRate + d)).toFixed(2)}%{d === 0 && ' (now)'}</th><td>{inr(r.emi)}</td><td>{inrWords(r.totalPaid)}</td>
                  <td>{d === 0 ? '' : `${diff > 0 ? '+' : ''}${inrWords(diff)}`}</td></tr>
              })}</tbody>
            </table></div>
          </Section>}

          <Section title="Will it cut your tax?">
            <Pick label="Who takes the loan?" value={s.tax.claimant} onChange={v => tax({ claimant: v })} options={[{ v: 'student', t: 'The student' }, { v: 'parent', t: 'A parent' }]} hint="Only the borrower can claim the interest." />
            {s.tax.claimant === 'student'
              ? <><Row label="First job, yearly salary before tax" before="₹" value={s.tax.studentSalary} onChange={v => tax({ studentSalary: v })} />
                <Row label="Raise each year" after="%" k="salaryGrowth" value={s.tax.salaryGrowth} onChange={v => tax({ salaryGrowth: v })} /></>
              : <Row label="Parent’s yearly salary before tax" before="₹" value={s.tax.parentIncome} onChange={v => tax({ parentIncome: v })} />}
            <Row label="Other deductions under the old regime" before="₹" value={s.tax.otherDeductions} onChange={v => tax({ otherDeductions: v })} hint="Section 80C savings, health insurance, rent (HRA). The standard deduction is already counted." />
            <p className={`headline ${tb.total > 1 ? 'good' : ''}`}>{tb.total > 1 ? `Yes, by about ${inrWords(tb.total)} over 8 years.` : 'No, not at this salary.'}</p>
            <p>{tb.total > 1
              ? 'That is what the deduction saves compared with your cheapest option without it. You only get it in years when you choose the old regime.'
              : 'Education loan interest is deductible only under the old tax regime, and the new regime costs you no more tax even without it. A salary up to about ₹12.75 lakh already pays no tax there.'}</p>
            {tb.total > 1 && <div className="scroll" tabIndex={0}><table>
              <thead><tr><th scope="col">Year</th><th scope="col">Interest paid</th><th scope="col">Tax, new regime</th><th scope="col">Tax, old regime</th><th scope="col">Saved</th></tr></thead>
              <tbody>{tb.years.map(y => <tr key={y.year}><th scope="row">{y.year}</th><td>{inr(y.interest)}</td><td>{inr(y.newTax)}</td><td>{inr(y.oldTax)}</td><td>{y.saving > 1 ? inr(y.saving) : ''}</td></tr>)}</tbody>
            </table></div>}
            <p className="hint">The deduction runs for 8 years from the first year you pay interest. {s.tax.claimant === 'student' && res.paidDuringStudy > 1 && 'Paying interest while studying starts that clock before you have an income. '}Estimate uses 2026-27 slabs for a salaried person under 60 earning up to ₹50 lakh.</p>
          </Section>

          <Section title="Year by year">
            <div className="actions"><button className="btn" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide the schedule' : 'Show the schedule'}</button><button className="btn" onClick={csv}>Download months as CSV</button></div>
            <div tabIndex={0} className={open ? "scroll schedule" : "scroll schedule closed"}><table>
              <thead><tr><th scope="col">Year</th><th scope="col">You pay</th><th scope="col">Interest part</th><th scope="col">Loan part</th><th scope="col">Still owed</th></tr></thead>
              <tbody>{res.yearly.map(y => <tr key={y.year}><th scope="row">{y.year}</th><td>{inr(y.paid)}</td><td>{inr(y.interest)}</td><td>{inr(y.principal)}</td><td>{inr(y.closing)}</td></tr>)}</tbody>
            </table><p className="hint">One-time fees of {inr(res.upfrontCosts)} are paid at the start and are not in these rows.</p></div>
          </Section>

          <Section title="Ask before you sign">
            <ul className="asks">
              <li>Is interest during the course simple or compounded, and when is it added to the loan?</li>
              <li>Which benchmark is the rate linked to, and how often does it reset?</li>
              <li>What is the total of all fees in rupees, with GST?</li>
              <li>Is the insurance optional? Can I buy it elsewhere?</li>
              <li>Will you lower the rate if I pay interest while studying?</li>
              <li>What happens to the EMI start date if I don’t have a job by then?</li>
              <li>Is collateral or a guarantor needed, and when is it released?</li>
            </ul>
          </Section>
        </div>
      </div>
    </>
  )
}
