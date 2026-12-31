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
    .map((e) => ({
      wallet: name(e.wallet_id),
      date: e.occurred_on,
      expense: e.delta < 0 ? -e.delta : 0,
      income: e.delta > 0 ? e.delta : 0,
      description: e.type === 'transfer' ? e.description : e.description || (categoryName.get(e.category_id ?? '') ?? ''),
    }))
  const expense = rows.reduce((s, r) => s + r.expense, 0)
  const income = rows.reduce((s, r) => s + r.income, 0)
  return { rows, total: { expense, income, grand: expense + income } }
}

export async function toExcel({ rows, total }: ReturnType<typeof buildReport>): Promise<Blob> {
  // Loaded only when exporting, so the app itself stays small.
  const { default: write } = await import('write-excel-file/universal-single-thread')
  const head = (value: string, align: 'left' | 'right' = 'left') =>
    ({ value, align, fontWeight: 'bold', backgroundColor: '#29104A', textColor: '#FFE3DB' }) as const
  const money = (value: number) => (value === 0 ? null : ({ value, type: Number, format: '#,##0', align: 'right' }) as const)
  const last = rows.length + 1
  // Live formulas, plus the finished numbers for previews that can't calculate.
  const sum = (formula: string, value: number) =>
    ({ value, type: Number, formula, format: '#,##0', align: 'right', fontWeight: 'bold', backgroundColor: '#FFE3DB' }) as const
  const foot = (value?: string) => ({ value, fontWeight: 'bold', backgroundColor: '#FFE3DB' }) as const

  const sheet = [
    [head('Wallet'), head('Date'), head('Expenses', 'right'), head('Income', 'right'), head('Expenses + income', 'right'), head('Description')],
    ...rows.map((r) => [
      { value: r.wallet, type: String },
      { value: new Date(`${r.date}T00:00:00Z`), type: Date, format: 'dd/mm/yyyy', align: 'left' as const },
      money(r.expense),
      money(r.income),
      null,
      r.description ? { value: r.description, type: String } : null,
    ]),
    [foot('Total'), foot(), sum(`SUM(C2:C${last})`, total.expense), sum(`SUM(D2:D${last})`, total.income), sum(`C${last + 1}+D${last + 1}`, total.grand), foot()],
  ]
  return write(sheet, {
    sheet: 'CORA report',
    columns: [{ width: 18 }, { width: 13 }, { width: 18 }, { width: 18 }, { width: 18 }, { width: 42 }],
    stickyRowsCount: 1,
  }, { fontFamily: 'Calibri', fontSize: 11 }).toBlob()
}

export async function toPDF({ rows, total }: ReturnType<typeof buildReport>, title: string): Promise<Blob> {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' })
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(16)
  doc.text(title, 40, 44)
  autoTable(doc, {
    startY: 60,
    head: [['Wallet', 'Date', 'Expenses', 'Income', 'Expenses + income', 'Description']],
    body: rows.map((r) => [r.wallet, r.date, r.expense || '', r.income || '', '', r.description]),
    foot: [['Total', '', total.expense, total.income, total.grand, '']],
    headStyles: { fillColor: [41, 16, 74], textColor: [255, 227, 219] },
    footStyles: { fillColor: [255, 227, 219], textColor: [41, 16, 74], fontStyle: 'bold' },
    styles: { fontSize: 9, cellPadding: 5 },
    columnStyles: {
      0: { cellWidth: 85 },
      1: { cellWidth: 70 },
      2: { cellWidth: 75, halign: 'right' },
      3: { cellWidth: 75, halign: 'right' },
      4: { cellWidth: 95, halign: 'right' },
      5: { cellWidth: 'auto' },
    },
  })
  return doc.output('blob')
}

