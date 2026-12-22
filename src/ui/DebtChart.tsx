import { useLayoutEffect, useRef, useState } from 'react'
import type { LoanResult } from '../engine/loan.ts'
import { inrAxis, inr, span } from '../engine/format.ts'

const H = 280, T = 28, B = 46, L = 52, R = 10

function niceStep(max: number) {
  const raw = max / 4, p = Math.pow(10, Math.floor(Math.log10(raw)))
  return [1, 2, 2.5, 5, 10].map(m => m * p).find(s => s >= raw)!
}

/** What you owe, month by month. Green is money you borrowed, turmeric is interest piled on top. */
export function DebtChart({ res, courseYears }: { res: LoanResult; courseYears: number }) {
  const box = useRef<HTMLDivElement>(null)
  const [W, setW] = useState(760)
  const [at, setAt] = useState<number | null>(null)
  useLayoutEffect(() => {
    const el = box.current!
    const ro = new ResizeObserver(() => setW(Math.max(280, el.clientWidth)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const rows = res.schedule, n = rows.length
  const max = Math.max(...rows.map(r => r.balance), 1)
  const step = niceStep(max), top = Math.ceil(max * 1.02 / step) * step
  const x = (m: number) => L + (m / n) * (W - L - R)
  const y = (v: number) => T + (1 - v / top) * (H - T - B)
  const pts = [{ month: 0, balance: rows[0].borrowed, borrowed: rows[0].borrowed }, ...rows]
  const area = (f: (r: typeof pts[number]) => number, g: (r: typeof pts[number]) => number) =>
    'M' + pts.map(r => `${x(r.month).toFixed(1)},${y(f(r)).toFixed(1)}`).join('L') +
    'L' + [...pts].reverse().map(r => `${x(r.month).toFixed(1)},${y(g(r)).toFixed(1)}`).join('L') + 'Z'
  const own = (r: typeof pts[number]) => Math.min(r.balance, r.borrowed)
  const course = Math.min(n, courseYears * 12), emi = res.moratoriumMonths
  const stages = [
    { a: 0, b: course, t: 'Studying' }, { a: course, b: emi, t: 'Grace' }, { a: emi, b: n, t: 'Paying EMIs' },
  ].filter(s => s.b > s.a)
  const years = Math.ceil(n / 12), every = [1, 2, 3, 5, 10].find(e => (W - L - R) / (years / e) > (W < 480 ? 26 : 70)) ?? 10
  const cur = at === null ? null : pts[Math.min(n, at)]
  const month = cur?.month ?? 0

  return (
    <figure className="chart">
      <div ref={box} className="chart-box">
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
          {Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step).map(v => (
            <g key={v}><line className="grid" x1={L} x2={W - R} y1={y(v)} y2={y(v)} /><text x={L - 8} y={y(v) + 4} textAnchor="end">{inrAxis(v)}</text></g>
          ))}
          <path className="area-own" d={area(own, () => 0)} />
          <path className="area-cost" d={area(r => r.balance, own)} />
          {stages.map(s => (
            <g key={s.t}>
              {s.a > 0 && <line className="stage" x1={x(s.a)} x2={x(s.a)} y1={T - 8} y2={H - B + 6} />}
              {x(s.b) - x(s.a) > s.t.length * 8
                ? <text className="stage-name" x={(x(s.a) + x(s.b)) / 2} y={H - 6} textAnchor="middle">{s.t}</text>
                : s.t === 'Grace' && <text className="stage-name" x={(x(s.a) + x(s.b)) / 2} y={13} textAnchor="middle">{s.t}</text>}
            </g>
          ))}
          {[...new Set([...Array.from({ length: Math.floor(years / every) }, (_, i) => (i + 1) * every), Math.floor(n / 12)])].filter(v => v * 12 <= n && (v * 12 === n || x(n) - x(v * 12) > (W < 480 ? 26 : 90))).map(v => (
            <text key={v} x={x(v * 12)} y={H - B + 18} textAnchor={x(n) - x(v * 12) < 20 ? 'end' : 'middle'}>{W < 480 ? v : `Year ${v}`}</text>
          ))}
          {cur && <g><line className="cursor" x1={x(month)} x2={x(month)} y1={T - 8} y2={H - B} /><circle cx={x(month)} cy={y(cur.balance)} r="5" /></g>}
        </svg>
        <input className="scrub" type="range" min={0} max={n} value={at ?? emi} style={{ left: L - 8, width: W - L - R + 16 }}
          aria-label="Month to inspect" aria-valuetext={`Month ${at ?? emi}: you owe ${inr(pts[Math.min(n, at ?? emi)].balance)}`}
          onChange={e => setAt(Number(e.target.value))} onBlur={() => setAt(null)} onPointerLeave={() => setAt(null)}
          onPointerMove={e => { if (e.pointerType === 'mouse') { const b = e.currentTarget.getBoundingClientRect(); setAt(Math.round(Math.min(1, Math.max(0, (e.clientX - b.left - 8) / (b.width - 16))) * n)) } }} />
      </div>
      <figcaption>
        {cur
          ? <span>After {span(month)} you owe <b>{inr(cur.balance)}</b>{cur.balance > cur.borrowed + 1 && <>, which is <b className="cost">{inr(cur.balance - cur.borrowed)}</b> more than you were given</>}.</span>
          : <><span><i className="key own" />Money you borrowed</span><span><i className="key cost" />Interest added on top</span></>}
      </figcaption>
    </figure>
  )
}
