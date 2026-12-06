import type { Customer, Product, Transaction } from './types'
import { SAMPLE_BUSINESS, SAMPLE_CUSTOMERS, SAMPLE_PRODUCTS, SAMPLE_TRANSACTIONS } from './sample'
import type { Repo } from './repo'
import { uid } from './format'

/** Sample data kept in memory. Used for the preview; resets on reload. */
export function createDemoRepo(): Repo {
  let products: Product[] = SAMPLE_PRODUCTS.map(p => ({ ...p }))
  let transactions: Transaction[] = SAMPLE_TRANSACTIONS.map(t => ({ ...t }))
  let customers: Customer[] = SAMPLE_CUSTOMERS.map(c => ({ ...c, contacts: [...c.contacts] }))
  let receiptNo = 1
  const wait = () => new Promise(r => setTimeout(r, 120))

  return {
    mode: 'demo',
    async loadProducts() { await wait(); return products.map(p => ({ ...p })) },
    async loadRecent(limit = 7) { return [...transactions].sort((a, b) => b.date.localeCompare(a.date)).slice(0, limit) },
    async loadHistory(productId) { return transactions.filter(t => t.productId === productId).slice(0, 10) },
    async loadTodaySales() {
      const today = new Date().toDateString()
      const sales = transactions.filter(t => t.type === 'sale' && new Date(t.date).toDateString() === today)
      return { amount: sales.reduce((s, t) => s + t.amount, 0), count: sales.length }
    },
    async createProduct(input, initialStock) {
      await wait()
      products = [{ ...input, id: uid(), stock: initialStock, trackStock: true, status: 'active', createdAt: new Date().toISOString() }, ...products]
    },
    async updateProduct(id, input) { await wait(); products = products.map(p => (p.id === id ? { ...p, ...input } : p)) },
    async setStatus(id, status) { products = products.map(p => (p.id === id ? { ...p, status } : p)) },
    async restock(id, quantity, note) {
      await wait()
      const p = products.find(x => x.id === id)
      if (!p) throw new Error('Product not found')
      products = products.map(x => (x.id === id ? { ...x, stock: x.stock + quantity } : x))
      transactions = [{ id: uid(), type: 'restock', productId: id, productName: p.name, change: quantity, quantity, amount: quantity * p.costPrice, date: new Date().toISOString(), reference: note || 'Restock' }, ...transactions]
    },
  
    async loadBusiness() { return { ...SAMPLE_BUSINESS } },
    async loadCustomers() { return customers.map(c => ({ ...c })) },
    async createSale(input) {
      await wait()
      for (const l of input.lines) {
        const p = products.find(x => x.id === l.productId)
        if (!p) throw new Error('BAD_PRODUCT')
        if (p.trackStock && p.stock < l.qty) throw new Error(`INSUFFICIENT_STOCK|${p.name}|${p.stock}`)
      }
      const number = `BON-${String(receiptNo++).padStart(4, '0')}`
      const date = new Date().toISOString()
      const c = input.customer
      let customerName = c.name.trim()
      if (c.companyId) customerName = customers.find(x => x.id === c.companyId)?.name ?? customerName
      else if (customerName && c.saveAsNew) customers = [...customers, { id: uid(), name: customerName, phone: c.phone, contacts: [] }]
      for (const l of input.lines) {
        const p = products.find(x => x.id === l.productId)!
        if (!p.trackStock) continue
        products = products.map(x => (x.id === p.id ? { ...x, stock: x.stock - l.qty } : x))
        transactions = [{ id: uid(), type: 'sale', productId: p.id, productName: p.name, change: -l.qty, quantity: l.qty, amount: l.qty * l.unitPrice, date, reference: `Sale ${number}`, customer: customerName || undefined }, ...transactions]
      }
      const subtotal = input.lines.reduce((s, l) => s + Math.round(l.qty * l.unitPrice * 100) / 100, 0)
      const discount = Math.min(Math.max(input.discount, 0), subtotal)
      const taxAmount = Math.round((subtotal - discount) * SAMPLE_BUSINESS.taxRate) / 100
      return { id: uid(), number, date, lines: input.lines, subtotal, discount, taxRate: SAMPLE_BUSINESS.taxRate, taxAmount,
        total: subtotal - discount + taxAmount, method: input.method, customerName: customerName || 'Losse klant', phone: c.phone }
    },
  }
}
