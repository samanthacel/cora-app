import type { Wallet } from './types'

export function totalCounted(wallets: readonly Wallet[], balanceById: ReadonlyMap<string, number>): number {
  return wallets.reduce((sum, w) => (w.counted ? sum + (balanceById.get(w.id) ?? 0) : sum), 0)
}

export function notCounted(
  wallets: readonly Wallet[],
  balanceById: ReadonlyMap<string, number>,
): { count: number; total: number; names: string[] } {
  const list = wallets.filter((w) => !w.counted && !w.archived)
  return {
    count: list.length,
    total: list.reduce((sum, w) => sum + (balanceById.get(w.id) ?? 0), 0),
    names: list.map((w) => w.name),
  }
}
