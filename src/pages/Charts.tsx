import { useState } from 'react'
import { Link, Navigate, NavLink, useParams } from 'react-router'
import { BarChart, dayLabels, Donut, LineChart, PALETTE } from '../components/charts'
import { Icon } from '../components/Icon'
import { PeriodSheet } from '../components/PeriodSheet'
import { Empty, HideButton, Loading, MonthStepper, Segmented, Stepper } from '../components/ui'
import { useCashFlow, useCategoryTotals, useNetWorthBefore, useNetWorthFlow, useWallets } from '../lib/api'
import { axisDay, daysIn, defaultPeriod, monthLabel, MONTHS, monthOf, periodLabel, periodMonths, shortDay, thisMonth, today, yearOf, type Period } from '../lib/dates'
import { tableClass, useMoney } from '../lib/money'
import type { FlowRow, Kind, NetFlowRow } from '../lib/types'
import { notCounted } from '../lib/wallets'
import { useLookup } from '../lib/useLookup'
import { Budgets } from './Budgets'

const TABS = [['spend', 'Spend'], ['income', 'Income'], ['budget', 'Budget'], ['trend', 'Trend'], ['assets', 'Assets']]
const MODES = [['month', 'Month'], ['range', 'Range'], ['year', 'Year']] as const

export function Charts() {
  const { tab } = useParams()
  const [period, setPeriod] = useState<Period>(defaultPeriod)
  const [picking, setPicking] = useState(false)
  if (!TABS.some(([k]) => k === tab)) return <Navigate to="/charts/spend" replace />
  const budget = tab === 'budget'

  return (
    <main className="page">
      <header className="main-header charts-header">
        <h1>Charts</h1>
        <div className="buttons">
          <HideButton />
          {budget ? <MonthStepper month={period.month} onChange={(month) => setPeriod({ ...period, month })} />
            : <Segmented label="Period" options={MODES} value={period.mode} onChange={(mode) => setPeriod({ ...period, mode })} />}
        </div>
      </header>
      <nav className="chart-tabs" aria-label="Chart type">{TABS.map(([k, t]) => <NavLink key={k} to={`/charts/${k}`} replace>{t}</NavLink>)}</nav>
      {!budget && (
        <div className="period">
          {period.mode === 'range'
            ? <button type="button" className="stepper range" onClick={() => setPicking(true)}><Icon name="calendar" size={18} weight={2.2} /><span>{periodLabel(period)}</span><Icon name="down" size={14} weight={2.6} /></button>
            : <Stepper label={periodLabel(period)} onStep={(by) => setPeriod(period.mode === 'month' ? { ...period, month: period.month + by } : { ...period, year: period.year + by })} />}
        </div>
      )}
      {tab === 'spend' && <Split kind="expense" period={period} />}
      {tab === 'income' && <Split kind="income" period={period} />}
      {budget && <Budgets month={period.month} />}
      {tab === 'trend' && <Trend period={period} />}
      {tab === 'assets' && <Assets period={period} />}
      {picking && <PeriodSheet period={period} onClose={() => setPicking(false)} onApply={(p) => { setPeriod(p); setPicking(false) }} />}
    </main>
  )
}

function Split({ kind, period }: { kind: Kind; period: Period }) {
  const { rp } = useMoney()
  const { categories } = useLookup()
  const totals = useCategoryTotals(...periodMonths(period), kind)
  if (totals.isPending) return <Loading />
  if (totals.isError) return <Empty>Couldn’t load this chart.</Empty>
  const sum = totals.data.reduce((s, r) => s + r.total, 0)
  const rows = totals.data.map((r, i) => ({ ...r, color: PALETTE[i % PALETTE.length], name: categories.get(r.category_id)?.name ?? '…' }))
  const word = kind === 'expense' ? 'expenses' : 'income'
  return (
    <>
      <section className="card donut"><Donut title={`Total ${word}`} total={sum} slices={rows.map((r) => ({ color: r.color, value: r.total }))} /></section>
      {rows.length === 0 ? <Empty>No {word} in {periodLabel(period)}.</Empty> : (
        <div className="card top-gap">
          {rows.map((r) => (
            <div key={r.category_id} className="split-row">
              <i style={{ background: r.color }} /><b>{r.name}</b><small>{((r.total / sum) * 100).toFixed(1)}%</small><span>{rp(r.total)}</span>
            </div>
          ))}
        </div>
      )}
    </>
  )
}

/** Everything Trend and Assets share: which days or months to show, and their labels. */
function useSeries(period: Period) {
  const [from, to] = periodMonths(period)
  const daily = period.mode === 'month'
  const flow = useCashFlow(from, to, daily ? 'day' : 'month')
  const now = thisMonth()
  const all = flow.data ?? []
  // Leave out days and months that haven't happened, unless something is already logged there.
  const limit = daily ? (from === now ? today() : from > now ? '' : '9999') : today()
  const lastUsed = all.findLastIndex((r) => r.entries > 0)
  const shown = all.filter((r, i) => r.bucket <= limit || i <= lastUsed)
  const crossYear = yearOf(from) !== yearOf(to)
  const label = (r: FlowRow) => (daily ? axisDay(r.bucket) : `${MONTHS[monthOf(r.bucket) % 12]}${crossYear ? ` ${r.bucket.slice(2, 4)}` : ''}`)
  const long = (r: FlowRow) => (daily ? shortDay(r.bucket) : monthLabel(monthOf(r.bucket)))
  return { flow, all, shown, daily, from, label, long, slots: daily ? daysIn(from) : all.length }
}

function Trend({ period }: { period: Period }) {
  const { rp, bare } = useMoney()
  const { flow, all, shown, daily, from, label, long, slots } = useSeries(period)
  if (flow.isPending) return <Loading />
  if (flow.isError) return <Empty>Couldn’t load this chart.</Empty>
  const income = all.reduce((s, r) => s + r.income, 0)
  const expense = all.reduce((s, r) => s + r.expense, 0)
  const peakOf = (k: 'income' | 'expense') => shown.reduce((best, r, i) => (r[k] > shown[best][k] ? i : best), 0)
  const peak = shown.length && (income || expense) ? peakOf(income ? 'income' : 'expense') : undefined
  const rows = (daily ? shown.filter((r) => r.entries > 0) : shown).toReversed()
  return (
    <>
      <section className="card pad chart-card">
        <div className="chips">
          <span className="key"><i style={{ background: '#29104A' }} />Income {rp(income)}</span>
          <span className="key"><i style={{ background: '#845162' }} />Expenses {rp(expense)}</span>
        </div>
        {daily
          ? <LineChart aria={`Income and expenses per day, ${periodLabel(period)}`} zeroBased slots={slots} labels={dayLabels(slots, (from % 12) + 1, 7)} resting={peak}
              lines={[{ values: shown.map((r) => r.income), color: '#29104A', fill: true }, { values: shown.map((r) => r.expense), color: '#845162', dashed: true }]}
              describe={(i) => (i === peak && !shown[i].expense ? `${long(shown[i])} · ${rp(shown[i].income)}` : `${long(shown[i])} · in ${rp(shown[i].income)} · out ${rp(shown[i].expense)}`)} />
          : <BarChart aria={`Income and expenses per month, ${periodLabel(period)}`} rows={all.map((r) => ({ label: label(r), income: r.income, expense: r.expense }))} />}
      </section>
      {rows.length === 0 ? <Empty>Nothing logged in {periodLabel(period)}.</Empty> : (
        <div className="card top-gap clip">
          <table className={tableClass('numbers', 1e9, income, expense)}>
            <thead><tr><th>Period</th><th>Income</th><th>Expenses</th><th>Net</th></tr></thead>
            <tbody>{rows.map((r) => <tr key={r.bucket}><th>{label(r)}</th><td className="strong">{bare(r.income)}</td><td className="soft">{bare(r.expense)}</td><td className="strong">{bare(r.income - r.expense, true)}</td></tr>)}</tbody>
            <tfoot><tr><td>Total</td><td>{bare(income)}</td><td>{bare(expense)}</td><td>{bare(income - expense, true)}</td></tr></tfoot>
          </table>
        </div>
      )}
    </>
  )
}

/** Same windows and labels as useSeries, but from net_worth_flow so uncounted wallets stay out. */
function useNetSeries(period: Period) {
  const [from, to] = periodMonths(period)
  const daily = period.mode === 'month'
  const flow = useNetWorthFlow(from, to, daily ? 'day' : 'month')
  const now = thisMonth()
  const all = flow.data ?? []
  const limit = daily ? (from === now ? today() : from > now ? '' : '9999') : today()
  const lastUsed = all.findLastIndex((r) => r.entries > 0)
  const shown = all.filter((r, i) => r.bucket <= limit || i <= lastUsed)
  const crossYear = yearOf(from) !== yearOf(to)
  const label = (r: NetFlowRow) => (daily ? axisDay(r.bucket) : `${MONTHS[monthOf(r.bucket) % 12]}${crossYear ? ` ${r.bucket.slice(2, 4)}` : ''}`)
  const long = (r: NetFlowRow) => (daily ? shortDay(r.bucket) : monthLabel(monthOf(r.bucket)))
  return { flow, all, shown, daily, from, label, long, slots: daily ? daysIn(from) : all.length }
}

function Assets({ period }: { period: Period }) {
  const { rp, signed, bare } = useMoney()
  const { flow, shown, daily, from, label, long, slots } = useNetSeries(period)
  const opening = useNetWorthBefore(from)
  const wallets = useWallets()
  if (flow.isPending || opening.isPending) return <Loading />
  if (flow.isError || opening.isError) return <Empty>Couldn’t load this chart.</Empty>
  let running = opening.data
  const points = shown.map((r) => ({ ...r, change: r.delta, balance: (running += r.delta) }))
  const end = points.at(-1)?.balance ?? opening.data
  const change = end - opening.data
  const rows = (daily ? points.filter((r) => r.entries > 0) : points).toReversed()
  const every = Math.ceil(slots / 6)
  const leftOut = notCounted(wallets.data ?? [], new Map<string, number>())
  return (
    <>
      <section className="card pad chart-card">
        <p className="soft-label">Net worth</p>
        <div className="worth"><b>{rp(end)}</b><span>{signed(change)} {period.mode === 'month' ? 'this month' : period.mode === 'year' ? 'this year' : 'in range'}</span></div>
        {points.length > 0 && (
          <LineChart aria={`Net worth, ${periodLabel(period)}`} slots={slots} dots={!daily && slots <= 12} resting={points.length - 1}
            labels={daily ? dayLabels(slots, (from % 12) + 1, 7) : flow.data.flatMap((r, i) => (i % every === 0 ? [{ at: i, text: label(r) }] : []))}
            lines={[{ values: points.map((p) => p.balance), color: '#522C5D', fill: true }]} describe={(i) => `${long(points[i])} · ${rp(points[i].balance)}`} />
        )}
      </section>
      {leftOut.count > 0 && (
        <p className="left-out-note">
          {leftOut.count} {leftOut.count === 1 ? 'wallet' : 'wallets'} left out: {leftOut.names.slice(0, 2).join(', ')}
          {leftOut.count > 2 ? ` +${leftOut.count - 2} more` : ''} · <Link to="/wallets">Manage</Link>
        </p>
      )}
      <div className="card top-gap clip">
        <table className={tableClass('numbers', 1e12, end, change)}>
          <thead><tr><th>Period</th><th>Change</th><th>Balance</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.bucket}><th>{label(r)}</th><td className="strong">{bare(r.change, true)}</td><td>{bare(r.balance)}</td></tr>)}</tbody>
          <tfoot><tr><td>Period</td><td>{bare(change, true)}</td><td>{bare(end)}</td></tr></tfoot>
        </table>
      </div>
    </>
  )
}
