import { Link, useNavigate } from 'react-router'
import { Icon } from '../components/Icon'
import { cx, Empty, HideButton, Loading, RoundButton } from '../components/ui'
import { useBalances, useCashFlow, useGroups, useWallets } from '../lib/api'
import { thisMonth } from '../lib/dates'
import { useMoney } from '../lib/money'
import type { Wallet } from '../lib/types'
import { notCounted, totalCounted } from '../lib/wallets'

const BAR = ['#FFE3DB', '#E3B8B1', '#845162', '#C9B6E4', '#9E7FBF', '#F0CFA8']

export function Wallets() {
  const navigate = useNavigate()
  const { rp, signed } = useMoney()
  const groups = useGroups()
  const wallets = useWallets()
  const balances = useBalances()
  const month = thisMonth()
  const flow = useCashFlow(month, month, 'month')

  const ready = groups.data && wallets.data && balances.data
  const balance = new Map((balances.data ?? []).map((b) => [b.wallet_id, b.balance]))
  const sum = (list: Wallet[]) => list.reduce((s, w) => s + (balance.get(w.id) ?? 0), 0)
  const net = flow.data && flow.data[0].income - flow.data[0].expense

  const totalAssets = totalCounted(wallets.data ?? [], balance)
  const leftOut = notCounted(wallets.data ?? [], balance)
  const sections = (groups.data ?? []).map((g, i) => {
    const mine = (wallets.data ?? []).filter((w) => w.group_id === g.id)
    const visible = mine.filter((w) => !w.archived)
    const allUncounted = visible.length > 0 && visible.every((w) => !w.counted)
    return {
      ...g,
      total: sum(mine.filter((w) => w.counted)),
      fullTotal: sum(mine),
      hasCounted: visible.some((w) => w.counted),
      allUncounted,
      wallets: visible,
      tone: i % 3,
      color: BAR[i % BAR.length],
    }
  })
  const archived = (wallets.data ?? []).filter((w) => w.archived)

  return (
    <main className="page">
      <header className="main-header">
        <h1>Wallets</h1>
        <div className="buttons">
          <HideButton />
          <RoundButton icon="plus" label="Add wallet or group" dark onClick={() => navigate('/wallets/new')} />
        </div>
      </header>
      <section className="hero">
        <i className="blob" />
        <p className="label">Total assets</p>
        <p className="big xl">{rp(ready ? totalAssets : undefined)}</p>
        {ready && leftOut.count > 0 && <p className="not-counted">Not counted · {leftOut.count} {leftOut.count === 1 ? 'wallet' : 'wallets'} {signed(leftOut.total)}</p>}
        <p className="chip"><Icon name={net !== undefined && net < 0 ? 'arrowDown' : 'arrowUp'} size={12} weight={3.2} />{signed(net)} this month</p>
        <div className="share">{sections.filter((s) => s.total > 0).map((s) => <i key={s.id} style={{ flexGrow: s.total, background: s.color }} />)}</div>
        <div className="legend">{sections.filter((s) => s.hasCounted).map((s) => <span key={s.id}><i style={{ background: s.color }} />{s.name}</span>)}</div>
      </section>

      {!ready ? <Loading /> : wallets.data.length === 0 ? <Empty>No wallets yet. <Link to="/wallets/new">Add your first one</Link>, for example BCA.</Empty>
        : sections.filter((s) => s.wallets.length > 0).map((s) => (
          <WalletList key={s.id} title={s.name} total={rp(s.allUncounted ? s.fullTotal : s.total)} pill={s.allUncounted} markUncounted wallets={s.wallets} tone={s.tone} balance={balance} />
        ))}
      {ready && archived.length > 0 && <WalletList title="Archived" total={rp(sum(archived))} wallets={archived} tone={0} balance={balance} />}
    </main>
  )
}

function WalletList({ title, total, wallets, tone, balance, pill, markUncounted }: {
  title: string; total: string; wallets: Wallet[]; tone: number; balance: Map<string, number>; pill?: boolean; markUncounted?: boolean
}) {
  const { rp } = useMoney()
  return (
    <section>
      <div className="group-head"><h2>{title}{pill && <span className="count-pill">Not in total</span>}</h2><span>{total}</span></div>
      <div className="card">
        {wallets.map((w) => {
          const out = !!markUncounted && !w.counted
          return (
            <Link key={w.id} to={`/wallets/${w.id}`} className="row slim">
              <span className={cx('tile small', out ? 'uncounted' : tone === 1 && 'rose', !out && tone === 2 && 'dark')}><Icon name={w.icon} /></span>
              <span className="grow"><b>{w.name}</b>{out && <small>Left out of Total assets</small>}</span>
              <span className="amount">{rp(balance.get(w.id))}</span>
              <Icon name="right" size={14} weight={2.6} />
            </Link>
          )
        })}
      </div>
    </section>
  )
}
