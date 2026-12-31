// Dates are plain "YYYY-MM-DD" text in the phone's own time zone, so a purchase
// at 23:30 in Jakarta never slips to another day. Months are counted as one
// number (year * 12 + month) which makes ranges across years simple.

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const two = (n: number) => String(n).padStart(2, '0')

export const toISO = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`
export const today = () => toISO(new Date())

export const monthOf = (iso: string) => Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7)) - 1
export const thisMonth = () => monthOf(today())
export const yearOf = (m: number) => Math.floor(m / 12)
export const daysIn = (m: number) => new Date(yearOf(m), (m % 12) + 1, 0).getDate()
export const firstDay = (m: number) => `${yearOf(m)}-${two((m % 12) + 1)}-01`
export const lastDay = (m: number) => `${yearOf(m)}-${two((m % 12) + 1)}-${two(daysIn(m))}`

export const monthLabel = (m: number) => `${MONTHS[m % 12]} ${yearOf(m)}`
export const rangeLabel = (a: number, b: number) =>
  a === b ? monthLabel(a)
  : yearOf(a) === yearOf(b) ? `${MONTHS[a % 12]} – ${monthLabel(b)}`
  : `${monthLabel(a)} – ${monthLabel(b)}`

/** 2026-12-30 → "30 Dec" */
export const shortDay = (iso: string) => `${Number(iso.slice(8))} ${MONTHS[Number(iso.slice(5, 7)) - 1]}`
/** 2026-12-30 → "Wed, 30 Dec" */
export const longDay = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return `${DAYS[new Date(y, m - 1, d).getDay()]}, ${shortDay(iso)}`
}
/** 2026-12-30 → "12/30", the style used on chart axes */
export const axisDay = (iso: string) => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8))}`

export type PeriodMode = 'month' | 'range' | 'year'
export interface Period {
  mode: PeriodMode
  month: number
  from: number
  to: number
  year: number
}

export const defaultPeriod = (): Period => {
  const m = thisMonth()
  return { mode: 'month', month: m, from: m - 2, to: m, year: yearOf(m) }
}

export const periodMonths = (p: Period): [number, number] =>
  p.mode === 'month' ? [p.month, p.month] : p.mode === 'range' ? [p.from, p.to] : [p.year * 12, p.year * 12 + 11]

export const periodLabel = (p: Period) =>
  p.mode === 'month' ? monthLabel(p.month) : p.mode === 'range' ? rangeLabel(p.from, p.to) : String(p.year)
