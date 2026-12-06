const money = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const whole = new Intl.NumberFormat('en-US')

export const formatSRD = (value: number) => `SRD ${money.format(value)}`
export const formatNumber = (value: number) => whole.format(value)

export const formatDateTime = (iso: string) => {
  const d = new Date(iso)
  const today = new Date()
  const sameDay = d.toDateString() === today.toDateString()
  const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
  if (sameDay) return `Today, ${time}`
  return `${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}, ${time}`
}

export const uid = () => Math.random().toString(36).slice(2, 10)

export type StockLevel = 'ok' | 'low' | 'out'
export const stockLevel = (stock: number, min: number): StockLevel =>
  stock <= 0 ? 'out' : stock <= min ? 'low' : 'ok'

export const productLevel = (p: { stock: number; minStock: number; trackStock: boolean }): StockLevel =>
  p.trackStock ? stockLevel(p.stock, p.minStock) : 'ok'

export const cn = (...parts: Array<string | false | null | undefined>) => parts.filter(Boolean).join(' ')
