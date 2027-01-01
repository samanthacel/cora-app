import { useEffect, useState } from 'react'
import { Icon } from '../components/Icon'
import { cx, Empty, HideButton, Loading, MonthGrid, Segmented, Stepper, SubHeader } from '../components/ui'
import { useCategories, useEntries, useOrderedWallets } from '../lib/api'
import { monthLabel, rangeLabel, thisMonth, yearOf } from '../lib/dates'
import { tableClass, useMoney } from '../lib/money'
import { buildReport, toExcel, toPDF } from '../lib/report'
import { toast } from '../lib/toast'

const toggle = <T,>(list: T[], x: T) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x])
const PREVIEW = 6

export function Export() {
  const { bare } = useMoney()
  const now = thisMonth()
  const wallets = useOrderedWallets()
  const categories = useCategories()
  const [year, setYear] = useState(yearOf(now))
  const [range, setRange] = useState<{ start: number; end: number | null }>({ start: now, end: now })
  const [off, setOff] = useState<string[]>([]) // wallets left out; so "all" is the default
  const [transfers, setTransfers] = useState(false)
  const [format, setFormat] = useState<'xlsx' | 'pdf'>('xlsx')
  const [building, setBuilding] = useState(false)
  const [ready, setReady] = useState<File | null>(null)

  const months = range.end === null ? [range.start] : Array.from({ length: range.end - range.start + 1 }, (_, i) => range.start + i)
  const pick = (m: number) => setRange((r) => (r.end === null ? { start: Math.min(r.start, m), end: Math.max(r.start, m) } : { start: m, end: null }))
  const list = wallets ?? []
  const chosen = list.filter((w) => !off.includes(w.id))
  const allOn = off.length === 0
  const entries = useEntries(chosen.map((w) => w.id), months)
  const report = entries.data && categories.data ? buildReport(entries.data, list, categories.data, transfers) : undefined

  // Any change makes a prepared file out of date.
  const signature = JSON.stringify([months, off, transfers, format, entries.dataUpdatedAt])
  useEffect(() => setReady(null), [signature])

  const send = async (file: File) => {
    // iPhone: the share sheet (Save to Files, WhatsApp, Mail…). Computer: a normal download.
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file] })
        setReady(null)
      } catch (e) {
        // Safari wants a fresh tap if building took a while: offer the finished file.
        if ((e as Error).name === 'NotAllowedError') setReady(file)
        else if ((e as Error).name !== 'AbortError') throw e
      }
      return
    }
    const url = URL.createObjectURL(file)
    Object.assign(document.createElement('a'), { href: url, download: file.name }).click()
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  }

  const build = async () => {
    if (!report || building) return
    setBuilding(true)
    try {
      if (ready) return await send(ready)
      const sorted = [...months].sort((a, b) => a - b)
      const label = rangeLabel(sorted[0], sorted.at(-1)!).replace(/ – /g, ' - ')
      const span = label.replace(/ /g, '_')
      const blob = format === 'pdf' ? await toPDF(report, `CORA report · ${label}`) : await toExcel(report)
      const mime = format === 'pdf' ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      await send(new File([blob], `CORA_${span}.${format}`, { type: mime }))
    } catch {
      toast('Couldn’t create the file. Please try again.')
    } finally {
      setBuilding(false)
    }
  }

  const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`
  const other = months.filter((m) => yearOf(m) !== year)
  const summary = range.end === null
    ? `${monthLabel(range.start)} · tap another month to finish`
    : `${monthLabel(range.start)} to ${monthLabel(range.end)} · ${count(months.length, 'month')}`

  return (
    <main className="page no-tabs form-page">
      <SubHeader title="Export report" fallback="/more" />
      <section className="field-block">
        <div className="between"><h2>Months</h2><Stepper label={String(year)} onStep={(by) => setYear(year + by)} className="bare" /></div>
        <MonthGrid year={year} isOn={() => false} onPick={pick} range={{ start: range.start, end: range.end, today: now }} />
        <p className="hint">{summary}</p>
        {other.length > 0 && <p className="hint">Also selected: {other.sort((a, b) => a - b).map(monthLabel).join(', ')}</p>}
      </section>
      <section className="field-block">
        <h2>Wallets</h2>
        <div className="chips">
          <Pick on={allOn} text="All wallets" onClick={() => setOff(allOn ? list.map((w) => w.id) : [])} />
          {list.map((w) => <Pick key={w.id} on={!off.includes(w.id)} text={w.name} onClick={() => setOff(allOn ? list.filter((x) => x.id !== w.id).map((x) => x.id) : toggle(off, w.id))} />)}
        </div>
      </section>
      <div className="switch-row">
        <span><b>Include transfers</b><small>{transfers ? 'Counted as money out and in, per wallet' : 'Only real income and expenses'}</small></span>
        <button type="button" role="switch" aria-checked={transfers} aria-label="Include transfers" className="switch" onClick={() => setTransfers(!transfers)}><i /></button>
      </div>
      <div className="between format-row">
        <h2>File format</h2>
        <Segmented label="File format" value={format} onChange={setFormat} options={[['xlsx', 'Excel'], ['pdf', 'PDF']]} />
      </div>
      <section className="card clip preview">
        <div className="between head"><h2>Preview</h2><span className="tagline"><HideButton plain /><span className="badge">.{format}</span></span></div>
        {chosen.length === 0 || months.length === 0 ? <Empty>Choose at least one month and one wallet.</Empty>
          : entries.isError ? <Empty>Couldn’t load the report.</Empty>
          : !report ? <Loading />
          : report.rows.length === 0 ? <Empty>No transactions for this choice.</Empty> : (
            <table className={tableClass('numbers six', 1e8, report.total.expense, report.total.income, report.total.grand)}>
              <thead><tr><th>Wallet</th><th>Date</th><th>Expenses</th><th>Income</th><th>Description</th><th title="Expenses + income">Total</th></tr></thead>
              <tbody>
                {report.rows.slice(0, PREVIEW).map((r, i) => (
                  <tr key={i}><td>{r.wallet}</td><td>{r.date.slice(8)}/{r.date.slice(5, 7)}</td><td className="soft">{bare(r.expense)}</td><td className={cx(r.income ? 'strong' : 'soft')}>{bare(r.income)}</td><td>{r.description}</td><td /></tr>
                ))}
                {report.rows.length > PREVIEW && <tr><td colSpan={6} className="soft rest">and {report.rows.length - PREVIEW} more rows in the file</td></tr>}
              </tbody>
              <tfoot><tr><td>Total</td><td /><td>{bare(report.total.expense)}</td><td>{bare(report.total.income)}</td><td /><td>{bare(report.total.grand)}</td></tr></tfoot>
            </table>
          )}
      </section>
      <div className="form-foot">
        <button type="button" className="primary" disabled={!report?.rows.length || building} onClick={build}>
          <Icon name="download" size={22} weight={2.2} />
          {building ? 'Preparing…' : ready ? 'File ready: tap to save' : `Export · ${count(months.length, 'month')} · ${count(chosen.length, 'wallet')}`}
        </button>
      </div>
    </main>
  )
}

function Pick({ on, text, label, onClick }: { on: boolean; text: string; label?: string; onClick: () => void }) {
  return <button type="button" className="outline chip-btn" aria-pressed={on} aria-label={label} onClick={onClick}>{on && <Icon name="check" size={14} weight={3.5} />}{text}</button>
}
