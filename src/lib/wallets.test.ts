import { describe, expect, it } from 'vitest'
import type { Wallet } from './types'
import { notCounted, totalCounted } from './wallets'

let seq = 0
const w = (name: string, balance: number, counted: boolean, archived = false): Wallet => ({
  id: `w-${++seq}`,
  group_id: 'g1',
  name,
  icon: 'bank',
  starting_balance: balance,
  counted,
  archived,
  sort_order: seq,
})
const balancesOf = (pairs: [Wallet, number][]) => new Map(pairs.map(([wallet, b]) => [wallet.id, b]))

describe('totalCounted and notCounted', () => {
  it('handles a mix of counted, uncounted, archived and negative balances', () => {
    const bca = w('BCA', 2_500_000, true)
    const cc = w('Credit card', -1_850_000, false)
    const pay = w('Pay later', -420_000, false)
    const old = w('Old cash', 300_000, true, true)
    const gone = w('Old card', -50_000, false, true)
    const list = [bca, cc, pay, old, gone]
    const bal = balancesOf(list.map((x) => [x, x.starting_balance]))

    expect(totalCounted(list, bal)).toBe(2_800_000)
    expect(notCounted(list, bal)).toEqual({ count: 2, total: -2_270_000, names: ['Credit card', 'Pay later'] })
  })

  it('handles all counted', () => {
    const a = w('A', 100, true)
    const b = w('B', 250, true)
    const bal = balancesOf([[a, 100], [b, 250]])
    expect(totalCounted([a, b], bal)).toBe(350)
    expect(notCounted([a, b], bal)).toEqual({ count: 0, total: 0, names: [] })
  })

  it('handles all uncounted', () => {
    const a = w('CC', -1850, false)
    const b = w('PL', -420, false)
    const bal = balancesOf([[a, -1850], [b, -420]])
    expect(totalCounted([a, b], bal)).toBe(0)
    expect(notCounted([a, b], bal)).toEqual({ count: 2, total: -2270, names: ['CC', 'PL'] })
  })

  it('ignores archived uncounted wallets in notCounted but keeps archived counted in totalCounted', () => {
    const a = w('Active', 1000, true)
    const archCount = w('ArchCount', 500, true, true)
    const archSkip = w('ArchSkip', -200, false, true)
    const bal = balancesOf([[a, 1000], [archCount, 500], [archSkip, -200]])
    expect(totalCounted([a, archCount, archSkip], bal)).toBe(1500)
    expect(notCounted([a, archCount, archSkip], bal)).toEqual({ count: 0, total: 0, names: [] })
  })

  it('defaults missing balances to zero and handles empty lists', () => {
    const a = w('A', 100, true)
    const b = w('B', 100, false)
    expect(totalCounted([a, b], new Map())).toBe(0)
    expect(notCounted([a, b], new Map())).toEqual({ count: 1, total: 0, names: ['B'] })
    expect(totalCounted([], new Map())).toBe(0)
    expect(notCounted([], new Map())).toEqual({ count: 0, total: 0, names: [] })
  })
})
