import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { dayLabels, LineChart } from '../components/charts'
import { TxRow } from '../components/TxRow'
import { useTxSheet } from '../components/TxSheet'
import { Empty, HideButton, Loading, MonthStepper, RoundButton, SubHeader } from '../components/ui'
import { useBalanceBefore, useBalances, useGroups, useWalletFlow, useWallets, useWalletTx } from '../lib/api'
import { daysIn, monthLabel, monthOf, shortDay, thisMonth, today } from '../lib/dates'
import { useMoney } from '../lib/money'
import { useLookup } from '../lib/useLookup'

export function WalletDetail() {
  const id = useParams().id!
  const navigate = useNavigate()
  const { openTx } = useTxSheet()
  const { rp, signed } = useMoney()
  const [month, setMonth] = useState(thisMonth)
  const wallets = useWallets()
  const groups = useGroups()
  const balances = useBalances()
  const flow = useWalletFlow(id, month)
  const opening = useBalanceBefore(month, id)
  const tx = useWalletTx(id, month)
  const lookup = useLookup()

  const wallet = wallets.data?.find((w) => w.id === id)
  if (wallets.data && !wallet) return <main className="page"><SubHeader title="Wallet" fallback="/wallets" /><Empty>This wallet no longer exists.</Empty></main>

  const inTotal = flow.data?.reduce((s, d) => s + d.money_in, 0)
  const outTotal = flow.data?.reduce((s, d) => s + d.money_out, 0)
  const most = Math.max(inTotal ?? 0, outTotal ?? 0, 1)

  let running = opening.data ?? 0
  const line = (flow.data ?? []).map((d) => (running += d.money_in - d.money_out))
  // The current month's line stops today instead of drawing a made-up flat future.
  const lastTx = tx.data?.[0]?.occurred_on ?? ''
  const end = month === thisMonth() ? Math.max(Number(today().slice(8)), monthOf(lastTx || today()) === month ? Number(lastTx.slice(8)) : 0) : line.length
  const shown = line.slice(0, end)

  return (
    <main className="page no-tabs">
      <SubHeader title={wallet?.name ?? '…'} sub={groups.data?.find((g) => g.id === wallet?.group_id)?.name} fallback="/wallets"
        right={<><HideButton /><RoundButton icon="plus" label="Add transaction" dark onClick={() => openTx({ wallet: id })} /></>} />
      <section className="hero">
        <i className="blob" />
        <div className="between"><p className="label">Balance</p><RoundButton icon="pencil" label="Edit wallet" plain onClick={() => navigate(`/wallets/${id}/edit`)} /></div>
        <p className="big">{rp(balances.data?.find((b) => b.wallet_id === id)?.balance)}</p>
        {wallet && !wallet.counted && (
          <button type="button" className="uncounted-strip" onClick={() => navigate(`/wallets/${id}/edit`)}>Not counted in Total assets · Change</button>
        )}
        <MonthStepper month={month} onChange={setMonth} className="on-dark filled" />
        <Meter label="Money in" value={signed(inTotal)} pct={((inTotal ?? 0) / most) * 100} color="#FFE3DB" />
        <Meter label="Money out" value={signed(outTotal === undefined ? undefined : -outTotal)} pct={((outTotal ?? 0) / most) * 100} color="#E3B8B1" />
      </section>
      <section className="card pad">
        <div className="between"><h2>{month === thisMonth() ? 'Balance this month' : `Balance in ${monthLabel(month)}`}</h2></div>
        {flow.data && opening.data !== undefined
          ? <LineChart aria={`Balance of ${wallet?.name} per day in ${monthLabel(month)}`} slots={daysIn(month)} labels={dayLabels(daysIn(month), (month % 12) + 1, 4)}
              lines={[{ values: shown, color: '#522C5D', fill: true }]} resting={shown.length - 1} describe={(i) => `${shortDay(flow.data[i].day)} · ${rp(shown[i])}`} />
          : <Loading />}
      </section>
      <div className="section-head"><h2>Transactions</h2><span>{monthLabel(month)}</span></div>
      {tx.isPending ? <Loading /> : !tx.data?.length ? <Empty>No transactions in {monthLabel(month)}.</Empty>
        : <div className="card">{tx.data.map((t) => <TxRow key={t.id} tx={t} {...lookup} inWallet={id} showDate />)}</div>}
    </main>
  )
}

function Meter({ label, value, pct, color }: { label: string; value: string; pct: number; color: string }) {
  return (
    <div className="meter">
      <p><span>{label}</span><b>{value}</b></p>
      <div className="track"><i style={{ width: `${pct}%`, background: color }} /></div>
    </div>
  )
}
