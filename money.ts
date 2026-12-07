import type { Currency, CurrencySettings, InvoiceSummary, Product } from './types'

const fmt = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const formatMoney = (amount: number, currency: Currency | string) => `${currency} ${fmt.format(amount)}`
export const round2 = (n: number) => Math.round(n * 100) / 100

/** SRD for one unit of the currency (1 for SRD), or null if no rate is set. */
export const rateSrd = (cur: Currency, settings: CurrencySettings | null): number | null =>
  cur === 'SRD' ? 1 : cur === 'USD' ? settings?.usd ?? null : settings?.eur ?? null

/** A product's price in the chosen currency: its own USD/EUR price if set, otherwise converted from SRD. */
export function productPrice(p: Product, cur: Currency, settings: CurrencySettings | null): number {
  if (cur === 'USD' && p.priceUsd != null) return p.priceUsd
  if (cur === 'EUR' && p.priceEur != null) return p.priceEur
  const r = rateSrd(cur, settings)
  return r ? round2(p.sellingPrice / r) : p.sellingPrice
}

export const todayIso = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
export const addDaysIso = (iso: string, days: number) => {
  const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + days)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
export const formatDay = (iso: string | null, lang: 'nl' | 'en' = 'en') =>
  iso ? new Date(iso.length === 10 ? iso + 'T12:00:00' : iso).toLocaleDateString(lang === 'nl' ? 'nl-NL' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'

export type InvoiceState = 'open' | 'partial' | 'paid' | 'overdue' | 'cancelled'
export const outstanding = (i: Pick<InvoiceSummary, 'total' | 'paid' | 'status'>) => (i.status === 'unpaid' ? round2(i.total - i.paid) : 0)
export function invoiceState(i: Pick<InvoiceSummary, 'status' | 'paid' | 'dueDate'>): InvoiceState {
  if (i.status === 'void') return 'cancelled'
  if (i.status === 'paid') return 'paid'
  if (i.dueDate && i.dueDate < todayIso()) return 'overdue'
  return i.paid > 0 ? 'partial' : 'open'
}
export const STATE_LABEL: Record<InvoiceState, string> = { open: 'Open', partial: 'Part paid', paid: 'Paid', overdue: 'Overdue', cancelled: 'Cancelled' }
export const STATE_TONE: Record<InvoiceState, 'neutral' | 'amber' | 'green' | 'red'> = { open: 'neutral', partial: 'amber', paid: 'green', overdue: 'red', cancelled: 'neutral' }
