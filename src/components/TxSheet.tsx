import { createContext, useContext, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { useCategories, useOrderedWallets, useRemove, useSave } from '../lib/api'
import { calcError, evaluate } from '../lib/calc'
import { shortDay, today } from '../lib/dates'
import { dots } from '../lib/money'
import type { Tx, TxType, Wallet } from '../lib/types'
import { Icon } from './Icon'
import { AmountLine, Confirm, cx, Keypad, Segmented, Sheet } from './ui'

interface Draft {
  id?: string
  type: TxType
  amount: string
  wallet: string
  to: string
  category: string
  description: string
  date: string
}
interface OpenOptions { tx?: Tx; wallet?: string }

const Ctx = createContext<{ openTx: (o?: OpenOptions) => void } | null>(null)
export const useTxSheet = () => useContext(Ctx)!

const LAST_WALLET = 'cora-last-wallet'

export function TxSheetProvider({ children }: { children: ReactNode }) {
  const [draft, setDraft] = useState<Draft | null>(null)
  // Kept when you leave to add a category, so the amount isn't lost.
  const parked = useRef<Draft | null>(null)

  const openTx = ({ tx, wallet }: OpenOptions = {}) => {
    if (tx) {
      setDraft({
        id: tx.id, type: tx.type, amount: String(tx.amount), wallet: tx.wallet_id, to: tx.to_wallet_id ?? '',
        category: tx.category_id ?? '', description: tx.description, date: tx.occurred_on,
      })
    } else {
      setDraft(parked.current ?? {
        type: 'expense', amount: '', wallet: wallet ?? localStorage.getItem(LAST_WALLET) ?? '', to: '', category: '', description: '', date: today(),
      })
    }
    parked.current = null
  }
  return (
    <Ctx value={{ openTx }}>
      {children}
      {draft && <TxSheet draft={draft} setDraft={setDraft} close={() => setDraft(null)} park={() => { parked.current = draft; setDraft(null) }} />}
    </Ctx>
  )
}

const TYPES = [['expense', 'Expense'], ['income', 'Income'], ['transfer', 'Transfer']] as const
const SIGN = { expense: '− ', income: '+ ', transfer: '' }

function TxSheet({ draft: d, setDraft, close, park }: { draft: Draft; setDraft: (d: Draft) => void; close: () => void; park: () => void }) {
  const navigate = useNavigate()
  const wallets = useOrderedWallets()
  const categories = useCategories()
  const save = useSave('transactions')
  const remove = useRemove('transactions')
  const [confirming, setConfirming] = useState(false)
  const set = (part: Partial<Draft>) => setDraft({ ...d, ...part })

  // Hidden wallets and categories stay selectable only where already in use.
  const usable = (wallets ?? []).filter((w) => !w.archived || w.id === d.wallet || w.id === d.to)
  const wallet = usable.find((w) => w.id === d.wallet) ?? usable.find((w) => !w.archived)
  const targets = usable.filter((w) => w.id !== wallet?.id)
  const to = targets.find((w) => w.id === d.to) ?? targets[0]
  const cats = (categories.data ?? []).filter((c) => c.kind === d.type && (!c.archived || c.id === d.category))
  const category = cats.find((c) => c.id === d.category) ?? cats[0]

  const value = evaluate(d.amount)
  const issue = calcError(d.amount) ?? (value !== null && value <= 0 ? 'Result must be above 0' : null)
  const ready = value !== null && value > 0 && wallet && d.date && (d.type === 'transfer' ? to : category)
  const busy = save.isPending || remove.isPending

  const submit = () => {
    const amount = evaluate(d.amount)
    if (amount === null || amount <= 0 || !ready || busy) return
    save.mutate(
      {
        id: d.id,
        type: d.type,
        amount,
        wallet_id: wallet.id,
        to_wallet_id: d.type === 'transfer' ? to!.id : null,
        category_id: d.type === 'transfer' ? null : category!.id,
        description: d.description.trim(),
        occurred_on: d.date,
      },
      { onSuccess: () => { localStorage.setItem(LAST_WALLET, wallet.id); close() } },
    )
  }
  const go = (path: string) => { park(); navigate(path) }

  if (wallets && usable.length === 0) {
    return (
      <Sheet title="Add a wallet first" onClose={close} className="small">
        <p className="note center">Transactions belong to a wallet, such as BCA or SeaBank.</p>
        <button type="button" className="primary" onClick={() => { close(); navigate('/wallets/new') }}>Add a wallet</button>
      </Sheet>
    )
  }

  return (
    <>
      <Sheet
        title={d.id ? 'Edit transaction' : 'Add transaction'}
        onClose={close}
        className="tx-sheet"
        head={<Segmented label="Transaction type" options={TYPES} value={d.type} onChange={(type) => set({ type, category: '' })} />}
      >
        <div className="wallet-pick">
          <WalletSelect label={d.type === 'expense' ? 'Paid from' : d.type === 'income' ? 'Goes to' : 'From'} value={wallet} options={usable} onChange={(id) => set({ wallet: id })} icon={d.type !== 'transfer'} />
          {d.type === 'transfer' && to && (
            <><Icon name="arrow" weight={2.6} /><WalletSelect label="To" value={to} options={targets} onChange={(id) => set({ to: id })} /></>
          )}
        </div>

        <div className="amount-card">
          <div className="top">
            <span>Amount · IDR</span>
            <label className="date-pill">
              <Icon name="calendar" size={14} weight={2.4} />
              {d.date === today() ? 'Today' : d.date ? shortDay(d.date) : 'Pick a date'}
              <input type="date" aria-label="Date" value={d.date} onChange={(e) => e.target.value && set({ date: e.target.value })} />
            </label>
          </div>
          <AmountLine expr={d.amount} hint={issue} />
          <output aria-live="polite">{value === null ? 'Rp —' : `${SIGN[d.type]}Rp ${dots(value)}`}</output>
          <input type="text" aria-label="Description" placeholder="Add a description" maxLength={200} value={d.description}
            onChange={(e) => set({ description: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} enterKeyHint="done" />
        </div>

        <div className="section-head">
          <h3>{d.type === 'transfer' ? 'Transfer to' : 'Category'}</h3>
          {d.type !== 'transfer' && <button type="button" className="link" onClick={() => go(`/categories?kind=${d.type}`)}>Manage</button>}
        </div>
        <div className="tiles">
          {d.type === 'transfer'
            ? targets.map((w) => <Tile key={w.id} icon={w.icon} name={w.name} on={w.id === to?.id} pick={() => set({ to: w.id })} />)
            : cats.map((c) => <Tile key={c.id} icon={c.icon} name={c.name} on={c.id === category?.id} pick={() => set({ category: c.id })} />)}
          {d.type !== 'transfer' && (
            <button type="button" className="pick new" onClick={() => go(`/categories?kind=${d.type}`)}><Icon name="plus" size={22} weight={2.6} /><span>New</span></button>
          )}
        </div>

        <div className="sheet-foot">
          <Keypad expr={d.amount} onExpr={(x) => set({ amount: x })} />
          <div className="actions">
            {d.id && <button type="button" className="delete" aria-label="Delete transaction" onClick={() => setConfirming(true)}><Icon name="trash" size={22} /></button>}
            <button type="button" className="primary" disabled={!ready || busy} onClick={submit}>
              <Icon name="check" weight={3} />{save.isPending ? 'Saving…' : d.id ? 'Save changes' : `Save ${d.type}`}
            </button>
          </div>
        </div>
      </Sheet>
      {confirming && (
        <Confirm title="Delete this?" text="The transaction is removed for good and your balances update." action="Delete transaction" busy={busy}
          onClose={() => setConfirming(false)} onConfirm={() => remove.mutate(d.id!, { onSuccess: close, onError: () => setConfirming(false) })} />
      )}
    </>
  )
}

export function Tile({ icon, name, on, pick }: { icon: string; name: string; on: boolean; pick: () => void }) {
  return (
    <button type="button" className={cx('pick', on && 'on')} aria-pressed={on} onClick={pick}><Icon name={icon} size={24} /><span>{name}</span></button>
  )
}

/** Looks like the mockup's pill; tapping opens the iPhone's own picker. */
function WalletSelect({ label, value, options, onChange, icon }: { label: string; value?: Wallet; options: Wallet[]; onChange: (id: string) => void; icon?: boolean }) {
  return (
    <label className="wallet-select">
      {icon && <span className="tile tiny"><Icon name={value?.icon ?? 'bank'} size={16} /></span>}
      <small>{label}</small>
      <b>{value?.name ?? '…'}</b>
      <Icon name="down" size={16} weight={2.6} />
      <select aria-label={label} value={value?.id ?? ''} onChange={(e) => onChange(e.target.value)}>
        {options.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
      </select>
    </label>
  )
}
