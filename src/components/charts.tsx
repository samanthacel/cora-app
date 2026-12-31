import { useId, useState, type PointerEvent } from 'react'
import { useMoney } from '../lib/money'

export const PALETTE = ['#29104A', '#E3B8B1', '#845162', '#C9B6E4', '#522C5D', '#9E7FBF', '#C98A8A', '#6E6A9E', '#F0CFA8', '#A8687E', '#D9CFEA', '#3D5A73']

const W = 326
const H = 130

export interface Line { values: number[]; color: string; dashed?: boolean; fill?: boolean }

/** Drag a finger along it to read any point. */
export function LineChart({ lines, slots, labels, describe, resting, dots, zeroBased, aria }: {
  lines: Line[]
  slots: number
  labels: { at: number; text: string }[]
  describe: (i: number) => string
  /** point to highlight when nobody is touching the chart */
  resting?: number
  dots?: boolean
  zeroBased?: boolean
  aria: string
}) {
  const id = useId()
  const [touch, setTouch] = useState<number | null>(null)
  const all = lines.flatMap((l) => l.values)
  const count = Math.max(0, ...lines.map((l) => l.values.length))
  let hi = Math.max(...all, 0)
  let lo = zeroBased ? 0 : Math.min(...all)
  if (!zeroBased && all.length) {
    hi = Math.max(...all)
    const pad = (hi - lo || Math.abs(hi) || 1) * 0.12
    lo -= pad
    hi += pad
  }
  if (hi === lo) hi = lo + 1
  const x = (i: number) => (slots <= 1 ? W / 2 : (i * W) / (slots - 1))
  const y = (v: number) => H - ((v - lo) / (hi - lo)) * H * 0.95
  const path = (v: number[]) => v.map((n, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(n).toFixed(1)}`).join(' ')

  const move = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    const at = ((e.clientX - box.left) / box.width) * (W + 20) - 10
    setTouch(Math.max(0, Math.min(count - 1, Math.round((at / W) * (slots - 1)))))
  }
  const active = touch ?? resting
  const showing = active !== undefined && active < count ? active : undefined
  const ax = showing === undefined ? 0 : x(showing)

  return (
    <svg viewBox={`-10 -26 ${W + 20} 178`} className="chart" role="img" aria-label={aria}
      onPointerDown={move} onPointerMove={(e) => (e.pointerType === 'mouse' || e.buttons) && move(e)}
      onPointerUp={() => setTouch(null)} onPointerCancel={() => setTouch(null)} onPointerLeave={() => setTouch(null)}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#E3B8B1" stopOpacity="0.85" />
          <stop offset="1" stopColor="#E3B8B1" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`M0 ${H / 2}H${W}M0 ${H}H${W}`} className="grid" />
      {lines.map((l) => l.fill && l.values.length > 1 && (
        <path key={l.color} d={`${path(l.values)} L${x(l.values.length - 1).toFixed(1)} ${H} L0 ${H} Z`} fill={`url(#${id})`} />
      ))}
      {lines.map((l) => (
        <path key={l.color} d={path(l.values)} fill="none" stroke={l.color} strokeWidth="2.7" strokeLinecap="round" strokeLinejoin="round" strokeDasharray={l.dashed ? '5 5' : undefined} />
      ))}
      {dots && lines[0].values.map((v, i) => <circle key={i} cx={x(i)} cy={y(v)} r="4.500" className="dot" />)}
      {showing !== undefined && (
        <>
          {touch !== null && <path d={`M${ax} 0V${H}`} className="cursor" />}
          {lines.map((l) => l.values[showing] !== undefined && (touch !== null || l === lines[0]) && (
            <circle key={l.color} cx={ax} cy={y(l.values[showing])} r="5" className="dot" style={{ fill: l.color }} />
          ))}
          <text x={ax} y={-13} textAnchor={ax > W * 0.62 ? 'end' : ax < W * 0.38 ? 'start' : 'middle'} className="callout">{describe(showing)}</text>
        </>
      )}
      {labels.map((l) => <text key={l.at} x={x(l.at)} y={H + 18} textAnchor={l.at === 0 && slots > 1 ? 'start' : l.at === slots - 1 && slots > 1 ? 'end' : 'middle'} className="axis">{l.text}</text>)}
    </svg>
  )
}

export function BarChart({ rows, aria }: { rows: { label: string; income: number; expense: number }[]; aria: string }) {
  const max = Math.max(1, ...rows.flatMap((r) => [r.income, r.expense]))
  const slot = W / rows.length
  const bar = Math.min(24, slot * 0.34)
  const h = (v: number) => (v / max) * H * 0.95
  const every = Math.ceil(rows.length / 12)
  return (
    <svg viewBox={`-2 -4 ${W + 4} 156`} className="chart" role="img" aria-label={aria}>
      <path d={`M0 ${H / 2}H${W}M0 ${H}H${W}`} className="grid" />
      {rows.map((r, i) => {
        const mid = i * slot + slot / 2
        return (
          <g key={i}>
            <rect x={mid - bar - 1} y={H - h(r.income)} width={bar} height={h(r.income)} rx={Math.min(3, bar / 2)} fill="#29104A" />
            <rect x={mid + 1} y={H - h(r.expense)} width={bar} height={h(r.expense)} rx={Math.min(3, bar / 2)} fill="#845162" />
            {i % every === 0 && <text x={mid} y={H + 17} textAnchor="middle" className="axis">{r.label}</text>}
          </g>
        )
      })}
    </svg>
  )
}

export function Donut({ slices, title, total }: { slices: { color: string; value: number }[]; title: string; total: number }) {
  const { rp } = useMoney()
  let used = 0
  return (
    <svg viewBox="0 0 200 200" width="204" height="204" role="img" aria-label={`${title}, split by category. The list below has the numbers.`}>
      <g transform="rotate(-90 100 100)" fill="none" strokeWidth="30">
        {total === 0 && <circle cx="100" cy="100" r="72" stroke="#FFE3DB" />}
        {total > 0 && slices.map((s, i) => {
          const pct = (s.value / total) * 100
          const len = slices.length === 1 ? 100 : Math.max(pct - 0.8, 0.2)
          const start = used
          used += pct
          return <circle key={i} cx="100" cy="100" r="72" pathLength="100" stroke={s.color} strokeDasharray={`${len} ${100 - len}`} strokeDashoffset={-start} />
        })}
      </g>
      <text x="100" y="94" textAnchor="middle" className="donut-title">{title}</text>
      <text x="100" y="116" textAnchor="middle" className="donut-total" style={total > 999_999_999 ? { fontSize: 12 } : undefined}>{rp(total)}</text>
    </svg>
  )
}

/** Evenly spread day labels for a month: 1, 6, 11 … last day. */
export const dayLabels = (days: number, month: number, count: number) =>
  Array.from({ length: count }, (_, i) => Math.round((i * (days - 1)) / (count - 1))).map((at) => ({ at, text: `${month}/${at + 1}` }))
