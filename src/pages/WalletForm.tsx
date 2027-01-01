import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { Icon, WALLET_ICONS } from '../components/Icon'
import { AmountLine, Confirm, cx, Keypad, Loading, Segmented, Sheet, SubHeader } from '../components/ui'
import { useBalances, useGroups, useRemove, useSave, useWallets } from '../lib/api'
import { calcError, evaluate } from '../lib/calc'
import { dots, useMoney } from '../lib/money'
import type { Group, Wallet } from '../lib/types'
import { totalCounted } from '../lib/wallets'

const ICON_NAMES: Record<string, string> = { bank: 'Bank', card: 'Card', piggy: 'Piggy bank', user: 'Person', case: 'Work', up: 'Growth', coin: 'Coin', cash: 'Cash' }

function IconPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="field-block">
      <p className="field-label">Pick an icon</p>
      <div className="icon-grid">
        {WALLET_ICONS.map((n) => (
          <button type="button" key={n} className="outline" aria-label={ICON_NAMES[n]} aria-pressed={n === value} onClick={() => onChange(n)}><Icon name={n} size={26} /></button>
        ))}
      </div>
    </div>
  )
}

/** /wallets/new : wallet or group, like the mockup */
export function NewWallet() {
  const [params, setParams] = useSearchParams()
  const mode = params.get('what') === 'group' ? 'group' : 'wallet'
  const groups = useGroups()
  const setMode = (m: 'wallet' | 'group') => setParams(m === 'group' ? { what: 'group' } : {}, { replace: true })
  return (
    <main className="page no-tabs form-page">
      <SubHeader title={mode === 'group' ? 'New group' : 'New wallet'} icon="close" fallback="/wallets" />
      <Segmented wide label="What to add" value={mode} onChange={setMode} options={[['wallet', 'New wallet'], ['group', 'New group']]} />
      {!groups.data ? <Loading /> : mode === 'group' ? <GroupFields onSaved={() => setMode('wallet')} /> : <WalletFields groups={groups.data} addGroup={() => setMode('group')} />}
    </main>
  )
}

export function EditWallet() {
  const { id } = useParams()
  const wallet = useWallets().data?.find((w) => w.id === id)
  const groups = useGroups()
  return (
    <main className="page no-tabs form-page">
      <SubHeader title="Edit wallet" icon="close" fallback={`/wallets/${id}`} />
      {wallet && groups.data ? <WalletFields groups={groups.data} wallet={wallet} /> : <Loading />}
    </main>
  )
}

export function EditGroup() {
  const { id } = useParams()
  const group = useGroups().data?.find((g) => g.id === id)
  const navigate = useNavigate()
  return (
    <main className="page no-tabs form-page">
      <SubHeader title="Edit group" icon="close" fallback="/groups" />
      {group ? <GroupFields group={group} onSaved={() => navigate('/groups', { replace: true })} /> : <Loading />}
    </main>
  )
}

function StartingBalanceSheet({ initial, onDone, onClose }: { initial: number; onDone: (v: number) => void; onClose: () => void }) {
  const [expr, setExpr] = useState(initial ? String(Math.abs(initial)) : '')
  const [minus, setMinus] = useState(initial < 0)
  const value = evaluate(expr)
  const total = value === null ? null : minus ? -value : value
  return (
    <Sheet title="Starting balance" onClose={onClose}>
      <div className="balance-card-row">
        <div className="amount-card">
          <div className="top"><span>Starting balance · IDR</span></div>
          <AmountLine expr={expr} hint={calcError(expr)} />
          <output aria-live="polite">{total === null ? 'Rp —' : `${total < 0 ? '− ' : ''}Rp ${dots(total)}`}</output>
        </div>
        <button type="button" className="outline sign" aria-pressed={minus} aria-label="Money I owe (negative balance)" onClick={() => setMinus(!minus)}>+/−</button>
      </div>
      <Keypad expr={expr} onExpr={setExpr} />
      <button type="button" className="primary" disabled={total === null} onClick={() => { if (total !== null) onDone(total) }}><Icon name="check" weight={3} />Done</button>
    </Sheet>
  )
}

function WalletFields({ groups, wallet, addGroup }: { groups: Group[]; wallet?: Wallet; addGroup?: () => void }) {
  const navigate = useNavigate()
  const { rp } = useMoney()
  const save = useSave('wallets')
  const remove = useRemove('wallets')
  const allWallets = useWallets().data
  const balances = useBalances().data
  const entries = balances?.find((b) => b.wallet_id === wallet?.id)?.entries
  const [name, setName] = useState(wallet?.name ?? '')
  const [group, setGroup] = useState(wallet?.group_id ?? groups[0]?.id ?? '')
  const [icon, setIcon] = useState(wallet?.icon ?? 'bank')
  const [starting, setStarting] = useState(wallet?.starting_balance ?? 0)
  const [counted, setCounted] = useState(wallet?.counted ?? true)
  const [balanceOpen, setBalanceOpen] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const busy = save.isPending || remove.isPending
  const startingText = `${starting < 0 ? '− ' : ''}Rp ${dots(starting)}`

  const balById = new Map((balances ?? []).map((b) => [b.wallet_id, b.balance]))
  const todayAssets = totalCounted(allWallets ?? [], balById)
  const curBalance = wallet ? (balById.get(wallet.id) ?? wallet.starting_balance) : starting
  const wasCounted = wallet?.counted ?? false
  const afterAssets = todayAssets + (counted && !wasCounted ? curBalance : !counted && wasCounted ? -curBalance : 0)
  const showChanges = counted !== (wallet?.counted ?? true) || !counted

  const submit = () =>
    save.mutate(
      { id: wallet?.id, name: name.trim(), group_id: group, icon, starting_balance: starting, counted },
      { onSuccess: () => navigate(wallet ? `/wallets/${wallet.id}` : '/wallets', { replace: true }) },
    )

  return (
    <form onSubmit={(e) => { e.preventDefault(); if (name.trim() && group && !busy) submit() }}>
      <label className="field-block"><span className="field-label">Wallet name</span>
        <input className="field" value={name} maxLength={40} placeholder="e.g. BCA, Mami, Ajaib" onChange={(e) => setName(e.target.value)} autoComplete="off" />
      </label>
      <div className="field-block">
        <p className="field-label">Group</p>
        <div className="chips">
          {groups.map((g) => <button type="button" key={g.id} className="outline chip-btn" aria-pressed={g.id === group} onClick={() => setGroup(g.id)}>{g.name}</button>)}
          {addGroup && <button type="button" className="chip-btn dashed" onClick={addGroup}>+ New group</button>}
        </div>
      </div>
      <div className="field-block">
        <label className="field-label" htmlFor="start">Starting balance · IDR</label>
        <button type="button" id="start" className="field balance-field" aria-label={`Starting balance, ${startingText}. Tap to change`} onClick={() => setBalanceOpen(true)}>
          {startingText}
        </button>
        <p className="hint">What was in it before your first transaction here. Use +/− for money you owe.</p>
      </div>
      <div className="switch-row counted-row">
        <div className="grow"><b>Count in Total assets</b><small>Turn off for credit cards, pay later, or money that isn't really yours yet. The wallet stays visible and keeps its own balance.</small></div>
        <button type="button" role="switch" aria-checked={counted} aria-label="Count in Total assets" className="switch" onClick={() => setCounted(!counted)}><i /></button>
      </div>
      {showChanges && (
        <div className="card changes-card">
          <h2>What this changes</h2>
          <div className="between"><span>Total assets</span><b>{rp(todayAssets)} → {rp(afterAssets)}</b></div>
          <div className="between"><span>Net worth chart</span><b>{counted ? 'Included' : 'Left out'}</b></div>
        </div>
      )}
      <IconPicker value={icon} onChange={setIcon} />
      {wallet && (
        <div className="field-block stack">
          <button type="button" className="secondary" disabled={busy}
            onClick={() => save.mutate({ id: wallet.id, archived: !wallet.archived }, { onSuccess: () => navigate('/wallets', { replace: true }) })}>
            {wallet.archived ? 'Bring back from archive' : 'Archive wallet'}
          </button>
          {entries === 0 && <button type="button" className="secondary warn" onClick={() => setConfirming(true)}>Delete wallet</button>}
          <p className="hint">Archiving hides it when adding transactions. Its history and balance stay.{entries ? ' Wallets with transactions can’t be deleted.' : ''}</p>
        </div>
      )}
      <div className="form-foot"><button className="primary" disabled={!name.trim() || !group || busy}><Icon name="check" weight={3} />Save wallet</button></div>
      {confirming && <Confirm title="Delete wallet?" text={`${wallet!.name} has no transactions. This can’t be undone.`} action="Delete wallet" busy={busy} onClose={() => setConfirming(false)}
        onConfirm={() => remove.mutate(wallet!.id, { onSuccess: () => navigate('/wallets', { replace: true }) })} />}
      {balanceOpen && <StartingBalanceSheet initial={starting} onDone={(v) => { setStarting(v); setBalanceOpen(false) }} onClose={() => setBalanceOpen(false)} />}
    </form>
  )
}

function GroupFields({ group, onSaved }: { group?: Group; onSaved: () => void }) {
  const save = useSave('wallet_groups')
  const remove = useRemove('wallet_groups')
  const used = useWallets().data?.some((w) => w.group_id === group?.id)
  const [name, setName] = useState(group?.name ?? '')
  const [icon, setIcon] = useState(group?.icon ?? 'bank')
  const busy = save.isPending || remove.isPending
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (name.trim() && !busy) save.mutate({ id: group?.id, name: name.trim(), icon }, { onSuccess: onSaved }) }}>
      <label className="field-block"><span className="field-label">Group name</span>
        <input className="field" value={name} maxLength={40} placeholder="e.g. Accounts, Receivables" onChange={(e) => setName(e.target.value)} autoComplete="off" />
      </label>
      <p className={cx('hint', 'inset')}>Groups keep your wallets tidy, like Accounts, Receivables or Investment. You can add more any time.</p>
      <IconPicker value={icon} onChange={setIcon} />
      {group && (
        <div className="field-block stack">
          <button type="button" className="secondary warn" disabled={busy || used !== false} onClick={() => remove.mutate(group.id, { onSuccess: onSaved })}>Delete group</button>
          {used && <p className="hint">Move its wallets to another group first.</p>}
        </div>
      )}
      <div className="form-foot"><button className="primary" disabled={!name.trim() || busy}><Icon name="check" weight={3} />Save group</button></div>
    </form>
  )
}
