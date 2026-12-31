import { useEffect, useLayoutEffect, useRef, useSyncExternalStore, type PointerEvent as ReactPointerEvent } from 'react'
import { explain, useRemove } from '../lib/api'
import { shortDay } from '../lib/dates'
import { useMoney } from '../lib/money'
import { supabase } from '../lib/supabase'
import { toast } from '../lib/toast'
import type { Category, Tx, Wallet } from '../lib/types'
import { Icon } from './Icon'
import { useTxSheet } from './TxSheet'
import { cx } from './ui'

const OPEN = 88
let openId: string | null = null
const listeners = new Set<() => void>()
const setOpen = (id: string | null) => {
  if (openId === id) return
  openId = id
  listeners.forEach((l) => l())
}
const subscribe = (l: () => void) => (listeners.add(l), () => void listeners.delete(l))

type Drag = {
  id: number; x: number; y: number; t: number; base: number
  dx: number; offset: number; velocity: number; horizontal: boolean; vertical: boolean
}

export function TxRow({ tx, wallets, categories, inWallet, showDate }: {
  tx: Tx; wallets: Map<string, Wallet>; categories: Map<string, Category>
  /** set on a wallet's own page: transfers then show as money in or out */
  inWallet?: string
  showDate?: boolean
}) {
  const { rp, signed } = useMoney()
  const { openTx } = useTxSheet()
  const remove = useRemove('transactions')
  const isOpen = useSyncExternalStore(subscribe, () => openId === tx.id, () => false)
  const root = useRef<HTMLDivElement>(null)
  const front = useRef<HTMLDivElement>(null)
  const drag = useRef<Drag | null>(null)
  const suppress = useRef(false)

  useLayoutEffect(() => {
    front.current?.style.setProperty('--swipe', isOpen ? `-${OPEN}px` : '0px')
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) return
    const outside = (e: Event) => { if (!root.current?.contains(e.target as Node)) setOpen(null) }
    const scroll = () => setOpen(null)
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(null) }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('scroll', scroll, true)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('scroll', scroll, true)
      document.removeEventListener('keydown', key)
    }
  }, [isOpen])

  const down = (e: ReactPointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), base: isOpen ? -OPEN : 0, dx: 0, offset: isOpen ? -OPEN : 0, velocity: 0, horizontal: false, vertical: false }
  }

  const move = (e: ReactPointerEvent) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId || d.vertical) return
    const dx = e.clientX - d.x
    const dy = e.clientY - d.y
    if (!d.horizontal) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return
      if (Math.abs(dy) >= Math.abs(dx)) {
        d.vertical = true
        drag.current = null
        return
      }
      d.horizontal = true
      front.current?.classList.add('dragging')
      front.current?.setPointerCapture(e.pointerId)
    }
    let x = d.base + dx
    if (x < -OPEN) x = -OPEN - Math.min(24, (-OPEN - x) * 0.25)
    if (x > 0) x = Math.min(24, x * 0.25)
    d.dx = dx
    d.offset = x
    d.velocity = dx / Math.max(1, performance.now() - d.t)
    front.current?.style.setProperty('--swipe', `${x}px`)
  }

  const up = (e: ReactPointerEvent) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    drag.current = null
    if (!d.horizontal) return
    front.current?.classList.remove('dragging')
    if (front.current?.hasPointerCapture(e.pointerId)) front.current.releasePointerCapture(e.pointerId)
    suppress.current = true
    setTimeout(() => { suppress.current = false }, 300)
    const flick = d.dx < -20 && d.velocity > 0.5
    const open = (isOpen ? d.offset < -44 : d.offset < -40) || flick
    front.current?.style.setProperty('--swipe', open ? `-${OPEN}px` : '0px')
    setOpen(open ? tx.id : null)
  }

  const tap = () => {
    if (suppress.current) { suppress.current = false; return }
    if (isOpen) { setOpen(null); return }
    openTx({ tx })
  }

  const del = () => {
    remove.mutate(tx.id, {
      onSuccess: () => {
        setOpen(null)
        toast('Transaction deleted', {
          label: 'Undo',
          run: () => {
            toast('Transaction restored')
            void supabase.from('transactions').insert(tx).then(({ error }) => { if (error) toast(explain(error)) })
          },
        })
      },
    })
  }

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
    <div ref={root} className={cx('tx-swipe', isOpen && 'open')}>
      <div className="tx-swipe-action">
        <button type="button" aria-label="Delete transaction" onClick={del}><Icon name="trash" size={22} weight={2.4} /></button>
      </div>
      <div ref={front} className="tx-swipe-front" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <button type="button" className="row" onClick={tap}>
          <span className={cx('tile', tx.type === 'income' && 'dark')}><Icon name={tx.type === 'transfer' ? 'swap' : (category?.icon ?? 'dots')} size={22} /></span>
          <span className="grow">
            <b>{tx.type === 'transfer' ? 'Transfer' : (category?.name ?? '…')}</b>
            {sub && <small>{sub}</small>}
          </span>
          <span className={cx('amount', positive ? 'plus' : (tx.type === 'expense' || inWallet) && 'minus')}>
            {tx.type === 'transfer' && !inWallet ? rp(tx.amount) : signed(positive ? tx.amount : -tx.amount)}
          </span>
        </button>
      </div>
    </div>
  )
}
