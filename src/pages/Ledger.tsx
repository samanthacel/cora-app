import { useDeferredValue, useState } from 'react'
import { Link } from 'react-router'
import { Icon, Mascot } from '../components/Icon'
import { TxRow } from '../components/TxRow'
import { useTxSheet } from '../components/TxSheet'
import { cx, Empty, HideButton, Loading, MonthStepper, RoundButton } from '../components/ui'
import { useMonthTx, useSearch, useWallets } from '../lib/api'
import { longDay, thisMonth } from '../lib/dates'
import { useMoney } from '../lib/money'
import type { Tx } from '../lib/types'
import { useLookup } from '../lib/useLookup'

const sum = (list: Tx[], type: Tx['type']) => list.reduce((s, t) => (t.type === type ? s + t.amount : s), 0)

export function Ledger() {
  const { openTx } = useTxSheet()
  const [searching, setSearching] = useState(false)
  return (
    <main className="page">
      <header className="main-header">
        <div className="brand"><Mascot size={42} /><h1>CORA</h1></div>
        <div className="buttons">
          <RoundButton icon={searching ? 'close' : 'search'} label={searching ? 'Close search' : 'Search'} onClick={() => setSearching(!searching)} />
          <HideButton />
          <RoundButton icon="plus" label="Add transaction" dark onClick={() => openTx()} />
        </div>
      </header>
      {searching ? <Search /> : <Month />}
    </main>
  )
}

function Month() {
  const { rp, signed } = useMoney()
  const [month, setMonth] = useState(thisMonth)
  const tx = useMonthTx(month)
  const wallets = useWallets()
  const income = tx.data && sum(tx.data, 'income')
  const expense = tx.data && sum(tx.data, 'expense')
  return (
    <>
      <section className="hero">
        <i className="blob" /><i className="blob two" />
        <MonthStepper month={month} onChange={setMonth} className="on-dark flush" />
        <p className="label">Net this month</p>
        <p className="big">{rp(tx.data && income! - expense!)}</p>
        <div className="split">
          <div><span><Icon name="arrowUp" size={14} weight={3} />Income</span><b>{signed(income)}</b></div>
          <div><span><Icon name="arrowDown" size={14} weight={3} />Expenses</span><b>{signed(expense === undefined ? undefined : -expense)}</b></div>
        </div>
      </section>
      {tx.isPending ? <Loading />
        : tx.isError ? <Empty>Couldn’t load your transactions. <button className="link" onClick={() => tx.refetch()}>Try again</button></Empty>
        : wallets.data?.length === 0 ? <Empty>Welcome! <Link to="/wallets/new">Add your first wallet</Link> to get started.</Empty>
        : tx.data.length === 0 ? <Empty>Nothing here yet. Tap + to add a transaction.</Empty>
        : <Days list={tx.data} />}
    </>
  )
}

function Search() {
  const [text, setText] = useState('')
  const q = useDeferredValue(text)
  const found = useSearch(q)
  return (
    <>
      <div className="search">
        <Icon name="search" weight={2.2} />
        <input type="search" autoFocus aria-label="Search transactions" placeholder="Description, category or wallet" value={text} onChange={(e) => setText(e.target.value)} />
      </div>
      {q.trim().length < 2 ? <Empty>Type at least two letters.</Empty>
        : found.isPending ? <Loading />
        : !found.data?.length ? <Empty>No match for “{q.trim()}”.</Empty>
        : <><Days list={found.data} plain />{found.data.length === 100 && <Empty>Showing the newest 100 matches.</Empty>}</>}
    </>
  )
}

function Days({ list, plain }: { list: Tx[]; plain?: boolean }) {
  const { signed } = useMoney()
  const lookup = useLookup()
  const days = new Map<string, Tx[]>()
  for (const t of list) days.set(t.occurred_on, [...(days.get(t.occurred_on) ?? []), t])
  return [...days].map(([day, items]) => {
    const net = sum(items, 'income') - sum(items, 'expense')
    return (
      <section key={day}>
        <div className="day-head">
          <h2>{longDay(day)}{plain && ` ${day.slice(0, 4)}`}</h2>
          {!plain && <span className={cx(net > 0 && 'plus')}>Net {signed(net)}</span>}
        </div>
        <div className="card">{items.map((t) => <TxRow key={t.id} tx={t} {...lookup} />)}</div>
      </section>
    )
  })
}
