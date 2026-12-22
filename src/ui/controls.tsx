import { createContext, useContext, useId, useState, type ReactNode } from 'react'
import { inrWords } from '../engine/format.ts'
import { limits } from '../state.ts'

const group = (v: number) => v.toLocaleString('en-IN', { maximumFractionDigits: 2 })

/** Shows a short message to the person, optionally with an undo. */
export const Notify = createContext<(text: string, undo?: () => void) => void>(() => {})

const units: [RegExp, number][] = [[/^(cr|crore|crores)$/, 1e7], [/^(l|lac|lacs|lakh|lakhs)$/, 1e5], [/^(k|thousand)$/, 1e3]]
/** Reads 1000000, 10,00,000, 10 lakh, 10L, 1.2 crore, 50k. */
export function parseAmount(text: string): number {
  const m = text.toLowerCase().replace(/[,₹\s]/g, '').match(/^(\d*\.?\d+|\d+\.)([a-z]*)%?$/)
  if (!m) return NaN
  const unit = m[2] ? units.find(([r]) => r.test(m[2]))?.[1] : 1
  return unit ? parseFloat(m[1]) * unit : NaN
}

/** Number box that groups digits the Indian way and only corrects the value once you leave it. */
export function Num({ value, onChange, label, k = '', min, max, className = '', id }: {
  value: number; onChange: (v: number) => void; label?: string; k?: string; min?: number; max?: number; className?: string; id?: string
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const [lo, hi] = [min ?? limits[k]?.[0] ?? 0, max ?? limits[k]?.[1] ?? 1_000_000_000]
  const whole = k === 'courseYears' || k === 'tenureYears' || k === 'graceMonths'
  const notify = useContext(Notify)
  const parse = (t: string) => { const n = parseAmount(t); return whole ? Math.round(n) : n }
  const say = (n: number) => k === 'principal' || hi >= 1_000_000 ? inrWords(n) : String(n)
  const text = draft ?? group(value)
  return (
    <input id={id} className={`num ${className}`} type="text" inputMode={whole ? 'numeric' : 'decimal'} autoComplete="off" aria-label={label}
      style={{ width: `calc(${Math.max(1.6, text.replace(/[,.]/g, '').length + (text.match(/[,.]/g)?.length ?? 0) * 0.45)}ch + 0.9em)` }} value={text}
      onFocus={e => { setDraft(group(value)); const el = e.currentTarget; requestAnimationFrame(() => el.select()) }}
      onChange={e => { setDraft(e.target.value); const n = parse(e.target.value); if (n >= lo && n <= hi) onChange(n) }}
      onBlur={() => {
        const t = (draft ?? '').trim(), n = parse(t)
        setDraft(null)
        if (!t) return
        if (Number.isNaN(n)) { notify(`“${t}” isn’t a number we can read. Try 1000000 or 10 lakh.`); return }
        if (n < lo) notify(`The smallest value here is ${say(lo)}.`)
        else if (n > hi) notify(`The largest value here is ${say(hi)}.`)
        else if (whole && parseAmount(t) !== n) notify(`Rounded to ${n}. This works in whole ${k === 'graceMonths' ? 'months' : 'years'}.`)
        const next = Math.min(hi, Math.max(lo, n))
        if (next !== value) onChange(next)
      }}
      onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} />
  )
}

export function Row({ label, hint, before, after, ...num }: {
  label: string; hint?: ReactNode; before?: string; after?: string; value: number; onChange: (v: number) => void; k?: string; min?: number; max?: number
}) {
  const id = useId()
  return (
    <div className="row">
      <div className="row-line">
        <label htmlFor={id}>{label}</label>
        <span className="row-num">{before && <span>{before}</span>}<Num id={id} {...num} />{after && <span>{after}</span>}</span>
      </div>
      {hint && <p className="hint">{hint}</p>}
    </div>
  )
}

export function Pick<T extends string>({ label, value, options, onChange, hint }: {
  label: string; value: T; options: { v: T; t: string; d?: string }[]; onChange: (v: T) => void; hint?: ReactNode
}) {
  const name = useId()
  return (
    <fieldset className="pick">
      <legend>{label}</legend>
      {options.map(o => (
        <label key={o.v}>
          <input type="radio" name={name} checked={value === o.v} onChange={() => onChange(o.v)} />
          <span>{o.t}{o.d && <small>{o.d}</small>}</span>
        </label>
      ))}
      {hint && <p className="hint">{hint}</p>}
    </fieldset>
  )
}

export function Check({ label, hint, value, onChange }: { label: string; hint?: ReactNode; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="check">
      <input type="checkbox" checked={value} onChange={e => onChange(e.target.checked)} />
      <span>{label}{hint && <small>{hint}</small>}</span>
    </label>
  )
}

export function Fold({ title, now, open, id, children }: { title: string; now: string; open?: boolean; id?: string; children: ReactNode }) {
  return (
    <details className="fold" open={open} id={id}>
      <summary><span className="fold-title">{title}</span><span className="fold-now">{now}</span></summary>
      <div className="fold-body">{children}</div>
    </details>
  )
}

export function Section({ title, intro, children, id, noPrint }: { title: string; intro?: ReactNode; children: ReactNode; id?: string; noPrint?: boolean }) {
  return (
    <section className={noPrint ? 'section no-print' : 'section'} id={id}>
      <h2 tabIndex={-1}>{title}</h2>
      {intro && <p className="intro">{intro}</p>}
      {children}
    </section>
  )
}

/** Opens the target if it folds, scrolls to it and moves focus there. */
export function goTo(id: string) {
  const el = document.getElementById(id)
  if (!el) return
  if (el instanceof HTMLDetailsElement) el.open = true
  el.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  focusOn(id)
}
export const focusOn = (id: string) => requestAnimationFrame(() => document.querySelector<HTMLElement>(`#${id} summary, #${id} h2`)?.focus({ preventScroll: true }))
