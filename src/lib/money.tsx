import { createContext, useContext, useState, type ReactNode } from 'react'

const MASK = '••••••'

/** 1234567 → "1.234.567" (sign dropped) */
export const dots = (n: number) => String(Math.abs(Math.trunc(n))).replace(/\B(?=(\d{3})+(?!\d))/g, '.')

interface Money {
  hidden: boolean
  toggle: () => void
  /** "Rp 1.000", and "− Rp 1.000" below zero */
  rp: (n: number | undefined) => string
  /** always with a sign: "+ Rp 1.000" */
  signed: (n: number | undefined) => string
  /** no "Rp", for tables; zero shows as a dash */
  bare: (n: number, sign?: boolean) => string
}

const Ctx = createContext<Money | null>(null)
const KEY = 'cora-hide'

export function MoneyProvider({ children }: { children: ReactNode }) {
  const [hidden, setHidden] = useState(() => localStorage.getItem(KEY) === '1')
  const show = (n: number) => (hidden ? MASK : dots(n))
  const value: Money = {
    hidden,
    toggle: () => setHidden((h) => (localStorage.setItem(KEY, h ? '0' : '1'), !h)),
    // Not loaded yet is "–", never a misleading zero.
    rp: (n) => (n === undefined ? 'Rp –' : `${n < 0 ? '− ' : ''}Rp ${show(n)}`),
    signed: (n) => (n === undefined ? 'Rp –' : `${n < 0 ? '− ' : n > 0 ? '+ ' : ''}Rp ${show(n)}`),
    bare: (n, sign) => (n === 0 ? '–' : `${sign || n < 0 ? (n < 0 ? '− ' : '+ ') : ''}${show(n)}`),
  }
  return <Ctx value={value}>{children}</Ctx>
}

export const useMoney = () => useContext(Ctx)!

/** Table class that shrinks the text when amounts get very long. */
export const tableClass = (base: string, limit: number, ...amounts: number[]) => {
  const most = Math.max(0, ...amounts.map(Math.abs))
  return most >= limit * 50 ? `${base} dense tiny` : most >= limit ? `${base} dense` : base
}
