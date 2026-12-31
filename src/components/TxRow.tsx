import { shortDay } from '../lib/dates'
import { useMoney } from '../lib/money'
import type { Category, Tx, Wallet } from '../lib/types'
import { Icon } from './Icon'
import { useTxSheet } from './TxSheet'
import { cx } from './ui'

export function TxRow({ tx, wallets, categories, inWallet, showDate }: {
  tx: Tx; wallets: Map<string, Wallet>; categories: Map<string, Category>
  /** set on a wallet's own page: transfers then show as money in or out */
  inWallet?: string
  showDate?: boolean
}) {
  const { rp, signed } = useMoney()
  const { openTx } = useTxSheet()
  const name = (id: string | null) => wallets.get(id ?? '')?.name ?? '…'
  const category = categories.get(tx.category_id ?? '')
  const incoming = inWallet ? tx.to_wallet_id === inWallet : false
  const positive = tx.type === 'income' || incoming

  let place: string
  if (tx.type !== 'transfer') place = inWallet ? '' : name(tx.wallet_id)
  else if (!inWallet) place = `${name(tx.wallet_id)} → ${name(tx.to_wallet_id)}`
  else place = incoming ? `from ${name(tx.wallet_id)}` : `to ${name(tx.to_wallet_id)}`

  const sub = [showDate && shortDay(tx.occurred_on), tx.type === 'transfer' ? place : tx.description, tx.type === 'transfer' ? tx.description : place]
    .filter(Boolean).join(' · ')

  return (
    <button type="button" className="row" onClick={() => openTx({ tx })}>
      <span className={cx('tile', tx.type === 'income' && 'dark')}><Icon name={tx.type === 'transfer' ? 'swap' : (category?.icon ?? 'dots')} size={22} /></span>
      <span className="grow">
        <b>{tx.type === 'transfer' ? 'Transfer' : (category?.name ?? '…')}</b>
        {sub && <small>{sub}</small>}
      </span>
      <span className={cx('amount', positive ? 'plus' : (tx.type === 'expense' || inWallet) && 'minus')}>
        {tx.type === 'transfer' && !inWallet ? rp(tx.amount) : signed(positive ? tx.amount : -tx.amount)}
      </span>
    </button>
  )
}
