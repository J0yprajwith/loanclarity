import { useId, useState, type ReactNode } from 'react'
import { limits } from '../state.ts'

const group = (v: number) => v.toLocaleString('en-IN', { maximumFractionDigits: 2 })

/** Number box that groups digits the Indian way and only corrects the value once you leave it. */
export function Num({ value, onChange, label, k = '', min, max, className = '', id }: {
  value: number; onChange: (v: number) => void; label?: string; k?: string; min?: number; max?: number; className?: string; id?: string
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const [lo, hi] = [min ?? limits[k]?.[0] ?? 0, max ?? limits[k]?.[1] ?? 1_000_000_000]
  const whole = k === 'courseYears' || k === 'tenureYears' || k === 'graceMonths'
  const parse = (t: string) => { const n = parseFloat(t.replace(/[^\d.]/g, '')); return Number.isFinite(n) ? (whole ? Math.round(n) : n) : NaN }
  const text = draft ?? group(value)
  return (
    <input id={id} className={`num ${className}`} type="text" inputMode={whole ? 'numeric' : 'decimal'} autoComplete="off" aria-label={label}
      style={{ width: `calc(${Math.max(1.6, text.replace(/[,.]/g, '').length + (text.match(/[,.]/g)?.length ?? 0) * 0.45)}ch + 0.9em)` }} value={text}
      onFocus={e => { setDraft(group(value)); const el = e.currentTarget; requestAnimationFrame(() => el.select()) }}
      onChange={e => { setDraft(e.target.value); const n = parse(e.target.value); if (n >= lo && n <= hi) onChange(n) }}
      onBlur={() => { const n = parse(draft ?? ''); onChange(Number.isNaN(n) ? value : Math.min(hi, Math.max(lo, n))); setDraft(null) }}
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

export function Fold({ title, now, open, children }: { title: string; now: string; open?: boolean; children: ReactNode }) {
  return (
    <details className="fold" open={open}>
      <summary><span className="fold-title">{title}</span><span className="fold-now">{now}</span></summary>
      <div className="fold-body">{children}</div>
    </details>
  )
}

export function Section({ title, intro, children, id }: { title: string; intro?: ReactNode; children: ReactNode; id?: string }) {
  return (
    <section className="section" id={id}>
      <h2>{title}</h2>
      {intro && <p className="intro">{intro}</p>}
      {children}
    </section>
  )
}
