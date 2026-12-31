import { useMemo } from 'react'
import { useCategories, useWallets } from './api'

/** Wallets and categories by id, for showing names next to transactions. */
export function useLookup() {
  const w = useWallets()
  const c = useCategories()
  return {
    wallets: useMemo(() => new Map((w.data ?? []).map((x) => [x.id, x])), [w.data]),
    categories: useMemo(() => new Map((c.data ?? []).map((x) => [x.id, x])), [c.data]),
  }
}
