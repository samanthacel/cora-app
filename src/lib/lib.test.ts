import { inflateRawSync, inflateSync } from 'node:zlib'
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
  const zipEntries = (bytes: Uint8Array): Record<string, string> => {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    let eocd = -1
    for (let i = bytes.length - 22; i >= 0; i--) {
      if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break }
    }
    expect(eocd).toBeGreaterThan(-1)
    const count = view.getUint16(eocd + 10, true)
    let pos = view.getUint32(eocd + 16, true)
    const out: Record<string, string> = {}
    const decoder = new TextDecoder()
    for (let n = 0; n < count; n++) {
      const method = view.getUint16(pos + 10, true)
      const size = view.getUint32(pos + 20, true)
      const nameLen = view.getUint16(pos + 28, true)
      const extraLen = view.getUint16(pos + 30, true)
      const commentLen = view.getUint16(pos + 32, true)
      const local = view.getUint32(pos + 42, true)
      const name = decoder.decode(bytes.subarray(pos + 46, pos + 46 + nameLen))
      const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true)
      const data = bytes.subarray(start, start + size)
      out[name] = decoder.decode(method === 8 ? inflateRawSync(data) : data)
      pos += 46 + nameLen + extraLen + commentLen
    }
    return out
  }
  const cellXml = (sheet: string, ref: string) => {
    const m = sheet.match(new RegExp(`(<c\\s+r="${ref}"[^>]*?)(?:/>|>([\\s\\S]*?)<\\/c>)`))
    if (!m) return ''
    return m[2] !== undefined ? `${m[1]}>${m[2]}</c>` : `${m[1]}/>`
  }

  it('creates a real .xlsx file with Expenses + income sixth and a total-cell formula', async () => {
    const report = buildReport([
      ...entries,
      entry({ wallet_id: 'b', occurred_on: '2026-12-31', delta: -20000, type: 'transfer', other_wallet_id: 's', description: 'pay back lunch' }),
    ], wallets, categories, true)
    const blob = await toExcel(report)
    const bytes = new Uint8Array(await blob.arrayBuffer())
    expect(String.fromCharCode(bytes[0], bytes[1])).toBe('PK')
    const files = zipEntries(bytes)
    const sheet = files['xl/worksheets/sheet1.xml']
    expect(sheet).toBeTruthy()
    const shared = files['xl/sharedStrings.xml']
      ? [...files['xl/sharedStrings.xml'].matchAll(/<si>([\s\S]*?)<\/si>/g)].map((si) =>
        [...si[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join(''))
      : []
    const textOf = (ref: string) => {
      const c = cellXml(sheet, ref)
      if (/ t="s"/.test(c)) return shared[Number(c.match(/<v>(\d+)<\/v>/)?.[1] ?? -1)] ?? ''
      return [...c.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join('')
    }
    const headers = ['A1', 'B1', 'C1', 'D1', 'E1', 'F1'].map(textOf)
    expect(headers).toEqual(['Wallet', 'Date', 'Expenses', 'Income', 'Description', 'Expenses + income'])
    expect(textOf('G1')).toBe('')

    const lastData = report.rows.length + 1
    const totalRow = lastData + 1
    expect(cellXml(sheet, `C${totalRow}`)).toContain(`<f>SUM(C2:C${lastData})</f>`)
    expect(cellXml(sheet, `D${totalRow}`)).toContain(`<f>SUM(D2:D${lastData})</f>`)
    expect(cellXml(sheet, `F${totalRow}`)).toContain(`<f>C${totalRow}+D${totalRow}</f>`)
    expect(cellXml(sheet, `F${totalRow}`)).toContain(`<v>${report.total.grand}</v>`)
    expect(cellXml(sheet, `E${totalRow}`)).not.toContain('<f>')
    expect(cellXml(sheet, `F1`)).not.toContain('<f>')

    const descriptions = report.rows.map((_, i) => textOf(`E${i + 2}`))
    expect(descriptions).toContain('pay back lunch')
    expect(descriptions.every((d) => !d.startsWith('Transfer'))).toBe(true)
  })
  it('creates a landscape .pdf with dots amounts and the Expenses + income footer', async () => {
    const report = buildReport(entries, wallets, categories, true)
    const blob = await toPDF(report, 'CORA report')
    const bytes = new Uint8Array(await blob.arrayBuffer())
    expect(String.fromCharCode(...bytes.slice(0, 4))).toBe('%PDF')
    const raw = new TextDecoder('latin1').decode(bytes)
    const box = raw.match(/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/)
    expect(box).toBeTruthy()
    expect(Number(box![1])).toBeGreaterThan(Number(box![2]))

    let content = ''
    for (const m of raw.matchAll(/stream\r?\n/g)) {
      const start = (m.index ?? 0) + m[0].length
      const end = raw.indexOf('endstream', start)
      if (end < 0) continue
      try {
        content += new TextDecoder('latin1').decode(inflateSync(bytes.subarray(start, end)))
      } catch {
        // uncompressed or non-Flate stream: raw bytes are already in `raw`
      }
    }
    content += raw
    expect(content).toContain(`Expenses + income: Rp ${dots(report.total.grand)}`)
    expect(content).toContain(dots(report.total.expense))
    expect(content).toContain('57.750')
    expect(content).not.toContain('Transfer to')
    expect(content).not.toContain('Transfer from')
  })
})
