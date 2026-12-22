import { useCallback, useEffect, useRef, useState } from 'react'
import { Plan } from './Plan.tsx'
import { Own } from './Own.tsx'
import { defaults, load, save, shareUrl, type State } from './state.ts'

export default function App() {
  const [s, setS] = useState<State>(load)
  const [toast, setToast] = useState<{ text: string; undo?: () => void } | null>(null)
  const timer = useRef(0)
  useEffect(() => save(s), [s])
  useEffect(() => { const f = () => { if (location.hash.startsWith('#s=')) setS(load()) }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
  const set = useCallback((f: (s: State) => State) => setS(f), [])
  const notify = useCallback((text: string, undo?: () => void) => {
    clearTimeout(timer.current)
    setToast({ text, undo })
    timer.current = window.setTimeout(() => setToast(null), 7000)
  }, [])

  const share = async () => {
    const url = shareUrl(s)
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) { await navigator.share({ title: 'LoanClarity', url }); return }
      await navigator.clipboard.writeText(url)
      notify('Link copied. It holds the loan terms, not your salary or family income.')
    } catch (e) { if ((e as Error).name !== 'AbortError') notify('Your browser blocked copying. Try again from the address bar’s share menu.') }
  }

  return (
    <div className="page">
      <header className="bar-top">
        <a className="brand" href="/">LoanClarity</a>
        <nav aria-label="What do you want to work out?">
          <button aria-pressed={s.view === 'plan'} onClick={() => set(p => ({ ...p, view: 'plan' }))}>Taking a loan</button>
          <button aria-pressed={s.view === 'own'} onClick={() => set(p => ({ ...p, view: 'own' }))}>Repaying one</button>
        </nav>
        <div className="tools">
          <button className="link" onClick={share}>Copy link</button>
          <button className="link" onClick={() => print()}>Print</button>
          <button className="link" onClick={() => { const before = s; set(() => ({ ...defaults, view: before.view })); notify('Back to the starting example', () => set(() => before)) }}>Start over</button>
        </div>
      </header>

      <main>{s.view === 'plan' ? <Plan s={s} set={set} notify={notify} /> : <Own s={s} set={set} />}</main>

      <footer>
        <details>
          <summary>How this is worked out, and where the rules come from</summary>
          <p>Interest is calculated monthly. Banks calculate it daily, so expect small differences from rounding and month lengths. Every rupee is counted in today’s figures, with no adjustment for inflation. Course years are assumed to start in April for the tax estimate, and only interest shown as paid in a year is counted.</p>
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

      <div className="toast-wrap" role="status">{toast && <div className="toast">{toast.text}{toast.undo && <button onClick={() => { toast.undo!(); setToast(null) }}>Undo</button>}</div>}</div>
    </div>
  )
}
