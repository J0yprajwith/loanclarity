import { compareOwn } from './engine/existing.ts'
import { inr, inrWords, span } from './engine/format.ts'
import type { State } from './state.ts'
import { Num, Row, Section } from './ui/controls.tsx'

export function Own({ s, set }: { s: State; set: (f: (s: State) => State) => void }) {
  const o = s.own
  const own = (patch: Partial<State['own']>) => set(p => ({ ...p, own: { ...p.own, ...patch } }))
  const c = compareOwn(o)
  const least = o.balance * o.rate / 1200
  return (
    <>
      <div className="top">
        <h1>Already paying EMIs? See how to finish sooner.</h1>
        <p className="sentence">
          I still owe <span className="nb">₹<Num label="Amount still owed in rupees" min={1000} value={o.balance} onChange={v => own({ balance: v })} /></span>{' '}
          at <span className="nb"><Num label="Interest rate, percent a year" k="rate" value={o.rate} onChange={v => own({ rate: v })} />%</span>,
          and pay <span className="nb">₹<Num label="Monthly EMI in rupees" min={100} value={o.emi} onChange={v => own({ emi: v })} /></span> a month.
        </p>
        <div className="answer" aria-live="polite">
          {c.now.closes ? <>
            <p className="answer-total">You’ll be done in <strong>{span(c.now.months)}</strong></p>
            <p className="answer-rest">You will pay <b className="cost">{inrWords(c.now.interest)}</b> more in interest on the way.</p>
          </> : <>
            <p className="answer-total bad">This EMI never clears the loan</p>
            <p className="answer-rest">Interest alone is {inr(least)} a month. Check the figures with your bank, or pay more than that.</p>
          </>}
        </div>
      </div>
      <div className="pair">
        <Section title="Pay extra">
          <Row label="More each month" before="₹" value={o.extra} onChange={v => own({ extra: v })} />
          <Row label="One payment today" before="₹" value={o.lump} onChange={v => own({ lump: v })} />
          {c.now.closes && c.extra.closes && <>
            <p className={`headline ${c.extra.months < c.now.months ? 'good' : ''}`}>{c.extra.months < c.now.months ? `Done ${span(c.now.months - c.extra.months)} sooner` : 'No change yet'}</p>
            <dl className="ledger">
              <div><dt>Interest saved</dt><dd>{inr(c.now.interest - c.extra.interest)}</dd></div>
              <div><dt>Time left</dt><dd>{span(c.extra.months)}</dd></div>
            </dl>
          </>}
          {!c.now.closes && c.extra.closes && <p className="headline good">With this, you’d finish in {span(c.extra.months)}</p>}
          <p className="hint">Tell the bank to shorten the loan, not lower the EMI. On a floating-rate education loan they can’t charge you for paying early.</p>
        </Section>
        <Section title="Move to a cheaper lender">
          <Row label="New rate" after="%" k="newRate" value={o.newRate} onChange={v => own({ newRate: v })} />
          <Row label="Cost of moving" before="₹" value={o.switchCost} onChange={v => own({ switchCost: v })} hint="New lender’s fee with GST, stamp duty and legal charges." />
          {c.now.closes && c.moved.closes && <>
            <p className={`headline ${c.switchSaving > 0 ? 'good' : 'bad'}`}>{c.switchSaving > 0 ? `Worth it. You keep ${inrWords(c.switchSaving)}` : 'Not worth it'}</p>
            <dl className="ledger">
              <div><dt>Cost of moving is recovered in</dt><dd>{Number.isFinite(c.breakEven) ? span(c.breakEven) : 'Never'}</dd></div>
              <div><dt>Time left, same EMI</dt><dd>{span(c.moved.months)}</dd></div>
            </dl>
          </>}
          <p className="hint">Ask your current bank to match the new rate first. That costs nothing. Moving can also end a government subsidy or guarantee, so check before you sign.</p>
        </Section>
      </div>
    </>
  )
}
