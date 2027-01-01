import { useState } from 'react'
import { Icon } from '../components/Icon'
import { Tile } from '../components/TxSheet'
import { AmountLine, cx, Empty, Keypad, Loading, Sheet } from '../components/ui'
import { useBudgets, useCategories, useSaveBudget } from '../lib/api'
import { calcError, evaluate } from '../lib/calc'
import { daysIn, monthLabel, thisMonth, today } from '../lib/dates'
import { dots, useMoney } from '../lib/money'
import type { BudgetRow } from '../lib/types'
import { useLookup } from '../lib/useLookup'

export function Budgets({ month }: { month: number }) {
  const { rp } = useMoney()
  const { categories } = useLookup()
  const budgets = useBudgets(month)
  const [editing, setEditing] = useState<{ category: string | null; row?: BudgetRow } | null>(null)
  if (budgets.isPending) return <Loading />
  if (budgets.isError) return <Empty>Couldn’t load your budgets.</Empty>

  const overall = budgets.data.find((b) => b.category_id === null)
  const rows = budgets.data.filter((b) => b.category_id !== null).sort((a, b) => b.spent / b.amount - a.spent / a.amount)
  // Without an overall budget, the card adds up the category budgets instead.
  const limit = overall?.amount ?? rows.reduce((s, r) => s + r.amount, 0)
  const spent = overall?.spent ?? rows.reduce((s, r) => s + r.spent, 0)
  const left = limit - spent
  const days = daysIn(month) - Number(today().slice(8))
  const when = month < thisMonth() ? 'finished' : month > thisMonth() ? 'not started' : days === 0 ? 'last day' : `${days} day${days === 1 ? '' : 's'} left`

  return (
    <>
      {limit > 0 && (
        <section className="hero budget">
          <i className="blob" />
          <div className="between">
            <p className="label">{overall ? 'Monthly budget' : 'All category budgets'}</p>
            <button type="button" className="pill" aria-label="Edit overall budget" onClick={() => setEditing({ category: null, row: overall })}>{overall ? 'Edit' : 'Set overall'}</button>
          </div>
          <p className="big mid">{rp(Math.abs(left))} <small>{left < 0 ? 'over' : 'left'}</small></p>
          <div className="track fat"><i style={{ width: `${Math.min(100, (spent / limit) * 100)}%`, background: '#FFE3DB' }} /></div>
          <p className="between foot"><span>Spent {rp(spent)}</span><span>of {rp(limit)} · {when}</span></p>
        </section>
      )}
      <div className="section-head">
        <h2>Category budgets</h2>
        <button type="button" className="small-primary" onClick={() => setEditing({ category: null, row: overall })}><Icon name="plus" size={18} weight={3} />New budget</button>
      </div>
      {rows.length === 0 ? <Empty>No category budgets for {monthLabel(month)}.</Empty> : (
        <div className="card clip">
          {rows.map((b) => {
            const over = b.spent - b.amount
            const name = categories.get(b.category_id!)?.name ?? '…'
            return (
              <button type="button" key={b.category_id} className="budget-row" aria-label={`Edit ${name} budget`} onClick={() => setEditing({ category: b.category_id, row: b })}>
                <span className="between"><b>{name}{over > 0 && <em>Over by {rp(over)}</em>}</b><small>{rp(b.spent)} / {rp(b.amount)}</small></span>
                <span className="track"><i className={cx(over > 0 && 'over')} style={{ width: `${Math.min(100, (b.spent / b.amount) * 100)}%` }} /></span>
              </button>
            )
          })}
        </div>
      )}
      {editing && <BudgetSheet month={month} existing={budgets.data} start={editing} close={() => setEditing(null)} />}
    </>
  )
}

function BudgetSheet({ month, existing, start, close }: {
  month: number; existing: BudgetRow[]; start: { category: string | null; row?: BudgetRow }; close: () => void
}) {
  const categories = (useCategories().data ?? []).filter((c) => c.kind === 'expense' && (!c.archived || c.id === start.category))
  const save = useSaveBudget()
  const [category, setCategory] = useState(start.category)
  const [amount, setAmount] = useState(start.row ? String(start.row.amount) : '')
  const [repeats, setRepeats] = useState(start.row?.repeats ?? true)
  const current = existing.find((b) => b.category_id === category)
  const pick = (id: string | null) => {
    const row = existing.find((b) => b.category_id === id)
    setCategory(id)
    setAmount(row ? String(row.amount) : '')
    setRepeats(row?.repeats ?? true)
  }
  const store = (value: number) => save.mutate({ category_id: category, month, amount: value, repeats: value === 0 ? true : repeats }, { onSuccess: close })
  const name = category === null ? 'Overall budget' : categories.find((c) => c.id === category)?.name
  const value = evaluate(amount)
  const issue = calcError(amount) ?? (value !== null && value <= 0 ? 'Result must be above 0' : null)
  const submit = () => {
    const v = evaluate(amount)
    if (v !== null && v > 0) store(v)
  }

  return (
    <Sheet title={current ? 'Edit budget' : 'New budget'} onClose={close} className="tx-sheet">
      <div className="amount-card">
        <div className="top"><span>{name} · monthly limit</span></div>
        <AmountLine expr={amount} hint={issue} />
        <output aria-live="polite">{value === null ? 'Rp —' : `Rp ${dots(value)}`}</output>
      </div>
      <div className="section-head"><h3>Category</h3></div>
      <div className="tiles short">
        <Tile icon="coin" name="Overall" on={category === null} pick={() => pick(null)} />
        {categories.map((c) => <Tile key={c.id} icon={c.icon} name={c.name} on={c.id === category} pick={() => pick(c.id)} />)}
      </div>
      <div className="switch-row">
        <span><b>Repeat every month</b><small>{repeats ? `From ${monthLabel(month)} on` : `Only ${monthLabel(month)}`}</small></span>
        <button type="button" role="switch" aria-checked={repeats} aria-label="Repeat every month" className="switch" onClick={() => setRepeats(!repeats)}><i /></button>
      </div>
      <div className="sheet-foot">
        <Keypad expr={amount} onExpr={setAmount} />
        <div className="actions">
          {current && <button type="button" className="delete" aria-label={`Remove this budget from ${monthLabel(month)} on`} disabled={save.isPending} onClick={() => store(0)}><Icon name="trash" size={22} /></button>}
          <button type="button" className="primary" disabled={value === null || value <= 0 || save.isPending} onClick={submit}><Icon name="check" weight={3} />Save budget</button>
        </div>
      </div>
    </Sheet>
  )
}
