import { useCallback, useEffect, useRef, useState } from 'react'
import { Plan, schemeOf } from './Plan.tsx'
import { computeLoan } from './engine/loan.ts'
import { inrWords, inr, span } from './engine/format.ts'
import { compareOwn } from './engine/existing.ts'
import { Notify } from './ui/controls.tsx'
import { Own } from './Own.tsx'
import { defaults, loadMine, loadShared, save, shareUrl, type State } from './state.ts'

export default function App() {
  const [first] = useState(() => { const shared = loadShared(); return { state: shared ?? loadMine(), shared: shared !== null } })
  const [s, setS] = useState<State>(first.state)
  const [shared, setShared] = useState(first.shared) // someone else's plan: not saved until the reader keeps it
  const [toast, setToast] = useState<{ text: string; undo?: () => void } | null>(null)
  const timer = useRef(0)
  useEffect(() => { if (!shared) save(s) }, [s, shared])
  useEffect(() => { const f = () => { const p = loadShared(); if (p) { setS(p); setShared(true); scrollTo(0, 0) } }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
  const set = useCallback((f: (s: State) => State) => setS(f), [])
  const notify = useCallback((text: string, undo?: () => void) => {
    clearTimeout(timer.current)
    setToast({ text, undo })
    timer.current = window.setTimeout(() => setToast(null), undo ? 20_000 : 8000)
  }, [])

  const share = async () => {
    const scheme = schemeOf(s), url = shareUrl(s, scheme)
    let text: string
    if (s.view === 'own') {
      const { now } = compareOwn(s.own)
      text = `Education loan: ${inrWords(s.own.balance)} left at ${s.own.rate}%. ${now.closes ? `Done in ${span(now.months)} with an EMI of ${inr(s.own.emi)}.` : ''}`.trim()
    } else {
      const r = computeLoan({ ...s.loan, subsidy: scheme })
      text = `Education loan of ${inrWords(r.loanAmount)} at ${s.loan.annualRate}%: pay back ${inrWords(r.totalPaid)}. EMI ${inr(r.emi)} a month, starting after ${span(r.moratoriumMonths)}.${scheme !== 'none' ? ' Counts a government interest subsidy that still needs approval.' : ''}`
    }
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) { await navigator.share({ title: 'LoanClarity', text, url }); return }
      await navigator.clipboard.writeText(`${text}\n${url}`)
      notify(`Summary and link copied. ${s.view === 'own' ? 'They show what you owe and your EMI.' : 'They leave out your salary, family income and tax details.'}`)
    } catch (e) { if ((e as Error).name !== 'AbortError') notify('Your browser blocked copying. Use Print to save a copy instead.') }
  }

  return (
    <Notify.Provider value={notify}><div className="page">
      <header className="bar-top">
        <a className="brand" href="/">LoanClarity</a>
        <nav aria-label="What do you want to work out?">
          <button aria-pressed={s.view === 'plan'} onClick={() => set(p => ({ ...p, view: 'plan' }))}>Taking a loan</button>
          <button aria-pressed={s.view === 'own'} onClick={() => set(p => ({ ...p, view: 'own' }))}>Repaying one</button>
        </nav>
        <div className="tools">
          <button className="link" onClick={share}>Share</button>
          <button className="link" onClick={() => print()}>Print</button>
          <button className="link" onClick={() => { const before = s; set(() => ({ ...defaults, view: before.view })); notify('Back to the starting example', () => set(() => before)) }}>Start over</button>
        </div>
      </header>

      {shared && <div className="shared" role="status">
        <p><b>You’re looking at a plan someone shared.</b> Your own saved numbers haven’t changed.</p>
        <div className="actions"><button className="btn small" onClick={() => { const mine = loadMine(); setShared(false); notify('Saved as your plan', () => setS(mine)) }}>Keep this one</button>
          <button className="btn small" onClick={() => { setS(loadMine()); setShared(false) }}>Back to mine</button></div>
      </div>}

      <main>{s.view === 'plan' ? <Plan s={s} set={set} /> : <Own s={s} set={set} />}</main>

      <footer>
        <details>
          <summary>How this is worked out, and where the rules come from</summary>
          <p>Interest is calculated monthly. Banks calculate it daily, so expect small differences from rounding and month lengths. Future payments are shown in the rupees you would actually pay, with no adjustment for inflation. Course years are assumed to start in April for the tax estimate, and only interest shown as paid in a year is counted.</p>
          <p>Future rates and subsidy approvals can’t be known. This is an estimate, not financial or tax advice, and your loan agreement is the final word.</p>
          <ul>
            <li><a href="https://static.pib.gov.in/WriteReadData/specificdocs/documents/2026/jul/doc2026729936401.pdf" target="_blank" rel="noreferrer">PM-Vidyalaxmi and CSIS rules</a>, Government of India, July 2026</li>
            <li><a href="https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=12878" target="_blank" rel="noreferrer">Pre-payment charges on loans</a>, Reserve Bank of India, July 2025</li>
            <li><a href="https://bankofmaharashtra.bank.in/model-education-loan-scheme" target="_blank" rel="noreferrer">Model education loan scheme</a>, Bank of Maharashtra</li>
            <li><a href="https://sbi.co.in/web/student-platform/repayment" target="_blank" rel="noreferrer">Repayment and interest concession</a>, State Bank of India</li>
            <li><a href="https://www.incometax.gov.in/" target="_blank" rel="noreferrer">Income Tax Department</a>. Slabs for 2026-27; interest deduction under section 129, earlier 80E</li>
          </ul>
          <p>Rules last checked on 23 December 2026.</p>
        </details>
        <p>Your numbers stay in this browser. Nothing is sent anywhere. Made by Kallepally Joy Prajwith. <a href="https://github.com/J0yprajwith/loanclarity" target="_blank" rel="noreferrer">See the code</a></p>
      </footer>

      <div className="toast-wrap" role="status">{toast && <div className="toast"><span>{toast.text}</span>{toast.undo && <button onClick={() => { toast.undo!(); setToast(null) }}>Undo</button>}<button aria-label="Dismiss" onClick={() => setToast(null)}>×</button></div>}</div>
    </div></Notify.Provider>
  )
}
