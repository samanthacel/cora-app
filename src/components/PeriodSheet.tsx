import { useState } from 'react'
import { periodLabel, thisMonth, yearOf, type Period } from '../lib/dates'
import { cx, MonthGrid, Segmented, Sheet, Stepper } from './ui'

export function PeriodSheet({ period, onApply, onClose }: { period: Period; onApply: (p: Period) => void; onClose: () => void }) {
  const [p, setP] = useState(period)
  const [year, setYear] = useState(yearOf(period.to))
  const [first, setFirst] = useState<number | null>(null)
  const now = thisMonth()
  const range = (from: number, to: number) => { setP({ ...p, from, to }); setYear(yearOf(to)); setFirst(null) }

  const pick = (m: number) => {
    if (p.mode === 'month') return setP({ ...p, month: m })
    if (first === null) { setFirst(m); setP({ ...p, from: m, to: m }) }
    else { setP({ ...p, from: Math.min(first, m), to: Math.max(first, m) }); setFirst(null) }
  }
  return (
    <Sheet title="Choose period" onClose={onClose}>
      <Segmented wide label="Period type" value={p.mode} onChange={(mode) => setP({ ...p, mode })} options={[['month', 'Month'], ['range', 'Range'], ['year', 'Year']]} />
      {p.mode === 'range' && (
        <div className="chips inset-chips">
          <button type="button" className="outline chip-btn" onClick={() => range(now - 2, now)}>Last 3 months</button>
          <button type="button" className="outline chip-btn" onClick={() => range(now - 5, now)}>Last 6 months</button>
          <button type="button" className="outline chip-btn" onClick={() => range(yearOf(now) * 12, now)}>This year</button>
        </div>
      )}
      {p.mode === 'year' ? (
        <div className="years">
          {[3, 2, 1, 0].map((n) => yearOf(now) - n).map((y) => <button type="button" key={y} className="outline" aria-pressed={y === p.year} onClick={() => setP({ ...p, year: y })}>{y}</button>)}
        </div>
      ) : (
        <>
          <div className="section-head"><Stepper label={String(year)} onStep={(by) => setYear(year + by)} className="bare" /><span>{p.mode === 'month' ? 'Tap a month' : first === null ? 'Tap a first and last month' : 'Now tap the last month'}</span></div>
          <MonthGrid year={year} onPick={pick} isOn={(m) => (p.mode === 'month' ? m === p.month : m === p.from || m === p.to)} isMid={(m) => p.mode === 'range' && m > p.from && m < p.to} />
        </>
      )}
      <p className={cx('summary')}>{periodLabel(p)}</p>
      <button type="button" className="primary" onClick={() => onApply(p)}>Apply</button>
    </Sheet>
  )
}
