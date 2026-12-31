import type { Category, Entry, Wallet } from './types'

export interface ReportRow {
  wallet: string
  date: string
  expense: number
  income: number
  description: string
}

/** Wallet by wallet in the order chosen on screen, oldest first inside each. */
export function buildReport(entries: Entry[], wallets: Wallet[], categories: Category[], withTransfers: boolean) {
  const walletById = new Map(wallets.map((w, i) => [w.id, { name: w.name, order: i }]))
  const categoryName = new Map(categories.map((c) => [c.id, c.name]))
  const name = (id: string | null) => walletById.get(id ?? '')?.name ?? 'other wallet'

  const rows: ReportRow[] = entries
    .filter((e) => withTransfers || e.type !== 'transfer')
    .sort(
      (a, b) =>
        walletById.get(a.wallet_id)!.order - walletById.get(b.wallet_id)!.order ||
        a.occurred_on.localeCompare(b.occurred_on) || a.created_at.localeCompare(b.created_at),
    )
    .map((e) => {
      const transfer = e.type === 'transfer' ? `Transfer ${e.delta < 0 ? 'to' : 'from'} ${name(e.other_wallet_id)}` : ''
      const description = e.type === 'transfer'
        ? [transfer, e.description].filter(Boolean).join(': ')
        : e.description || (categoryName.get(e.category_id ?? '') ?? '')
      return {
        wallet: name(e.wallet_id),
        date: e.occurred_on,
        expense: e.delta < 0 ? -e.delta : 0,
        income: e.delta > 0 ? e.delta : 0,
        description,
      }
    })
  const total = {
    expense: rows.reduce((s, r) => s + r.expense, 0),
    income: rows.reduce((s, r) => s + r.income, 0),
  }
  return { rows, total }
}

export async function toExcel({ rows, total }: ReturnType<typeof buildReport>): Promise<Blob> {
  // Loaded only when exporting, so the app itself stays small.
  const { default: write } = await import('write-excel-file/universal-single-thread')
  const head = (value: string, align: 'left' | 'right' = 'left') =>
    ({ value, align, fontWeight: 'bold', backgroundColor: '#29104A', textColor: '#FFE3DB' }) as const
  const money = (value: number) => (value === 0 ? null : ({ value, type: Number, format: '#,##0', align: 'right' }) as const)
  const last = rows.length + 1
  // A live SUM, plus the finished number for previews that can't calculate.
  const sum = (col: string, value: number) =>
    ({ value, type: Number, formula: `SUM(${col}2:${col}${last})`, format: '#,##0', align: 'right', fontWeight: 'bold', backgroundColor: '#FFE3DB' }) as const
  const foot = (value?: string) => ({ value, fontWeight: 'bold', backgroundColor: '#FFE3DB' }) as const

  const sheet = [
    [head('Wallet'), head('Date'), head('Expenses', 'right'), head('Income', 'right'), head('Description')],
    ...rows.map((r) => [
      { value: r.wallet, type: String },
      { value: new Date(`${r.date}T00:00:00Z`), type: Date, format: 'dd/mm/yyyy', align: 'left' as const },
      money(r.expense),
      money(r.income),
      r.description ? { value: r.description, type: String } : null,
    ]),
    [foot('Total'), foot(), sum('C', total.expense), sum('D', total.income), foot()],
  ]
  return write(sheet, {
    sheet: 'CORA report',
    columns: [{ width: 18 }, { width: 13 }, { width: 18 }, { width: 18 }, { width: 42 }],
    stickyRowsCount: 1,
  }, { fontFamily: 'Calibri', fontSize: 11 }).toBlob()
}

