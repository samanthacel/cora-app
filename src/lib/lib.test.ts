import { describe, expect, it } from 'vitest'
import { axisDay, daysIn, firstDay, lastDay, longDay, monthOf, rangeLabel, toISO } from './dates'
import { dots } from './money'
import { buildReport, toExcel, toPDF } from './report'
import type { Category, Entry, Wallet } from './types'

describe('dates', () => {
  it('handles month ends, leap years and year changes', () => {
    const dec = monthOf('2026-12-31')
    expect(lastDay(dec)).toBe('2026-12-31')
    expect(firstDay(dec + 1)).toBe('2027-01-01')
    expect(daysIn(monthOf('2028-02-10'))).toBe(29)
    expect(daysIn(monthOf('2027-02-10'))).toBe(28)
  })
  it('labels', () => {
    expect(longDay('2026-12-30')).toBe('Wed, 30 Dec')
    expect(axisDay('2026-12-05')).toBe('12/5')
    expect(rangeLabel(monthOf('2026-10-01'), monthOf('2026-12-01'))).toBe('Oct – Dec 2026')
    expect(rangeLabel(monthOf('2026-11-01'), monthOf('2027-01-01'))).toBe('Nov 2026 – Jan 2027')
  })
  it('late evening stays on the same day', () => {
    expect(toISO(new Date(2026, 11, 31, 23, 59))).toBe('2026-12-31')
  })
})

it('formats Rupiah with dots', () => {
  expect(dots(0)).toBe('0')
  expect(dots(1234567)).toBe('1.234.567')
  expect(dots(-999999999999)).toBe('999.999.999.999')
})

describe('report', () => {
  const wallets = [{ id: 'b', name: 'BCA' }, { id: 's', name: 'SuperBank' }] as Wallet[]
  const categories = [{ id: 'food', name: 'Food' }] as Category[]
  const entry = (e: Partial<Entry>) => ({ type: 'expense', category_id: 'food', description: '', other_wallet_id: null, created_at: '1', ...e }) as Entry
  const entries = [
    entry({ wallet_id: 's', occurred_on: '2026-12-29', delta: -57750, description: 'soto ebet' }),
    entry({ wallet_id: 'b', occurred_on: '2026-12-28', delta: 500000, type: 'income' }),
    entry({ wallet_id: 'b', occurred_on: '2026-12-30', delta: -70000, type: 'transfer', other_wallet_id: 's' }),
    entry({ wallet_id: 's', occurred_on: '2026-12-30', delta: 70000, type: 'transfer', other_wallet_id: 'b' }),
  ]
  it('leaves transfers out by default and falls back to the category name', () => {
    const r = buildReport(entries, wallets, categories, false)
    expect(r.rows.map((x) => [x.wallet, x.description])).toEqual([['BCA', 'Food'], ['SuperBank', 'soto ebet']])
    expect(r.total).toEqual({ expense: 57750, income: 500000, grand: 557750 })
  })
  it('can include transfers, which cancel out', () => {
    const r = buildReport(entries, wallets, categories, true)
    expect(r.rows[1].description).toBe('')
    expect(r.total).toEqual({ expense: 127750, income: 570000, grand: 697750 })
  })
  it('uses the transfer description as typed, with no prefix', () => {
    const r = buildReport([
      ...entries,
      entry({ wallet_id: 'b', occurred_on: '2026-12-31', delta: -20000, type: 'transfer', other_wallet_id: 's', description: 'pay back lunch' }),
    ], wallets, categories, true)
    expect(r.rows.find((x) => x.description === 'pay back lunch')).toBeTruthy()
    expect(r.rows.some((x) => x.description.startsWith('Transfer '))).toBe(false)
  })
  it('creates a real .xlsx file', async () => {
    const blob = await toExcel(buildReport(entries, wallets, categories, false))
    const bytes = new Uint8Array(await blob.arrayBuffer())
    expect(String.fromCharCode(bytes[0], bytes[1])).toBe('PK')
  })
  it('creates a real .pdf file', async () => {
    const blob = await toPDF(buildReport(entries, wallets, categories, false), 'CORA report')
    const bytes = new Uint8Array(await blob.arrayBuffer())
    expect(String.fromCharCode(...bytes.slice(0, 4))).toBe('%PDF')
  })
})
