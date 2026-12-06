import type { Product, Transaction } from '../types'
import { SAMPLE_PRODUCTS, SAMPLE_TRANSACTIONS } from './sample'
import type { Repo } from './repo'
import { uid } from '../lib/format'

/** Sample data kept in memory. Used for the preview; resets on reload. */
export function createDemoRepo(): Repo {
  let products: Product[] = SAMPLE_PRODUCTS.map(p => ({ ...p }))
  let transactions: Transaction[] = SAMPLE_TRANSACTIONS.map(t => ({ ...t }))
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
  }
}
