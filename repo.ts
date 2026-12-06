import type { Product, ProductInput, TodaySales, Transaction } from '../types'

/** Everything the screens need from storage. Two versions: Supabase (live) and in-memory sample data (demo). */
export interface Repo {
  mode: 'live' | 'demo'
  loadProducts(): Promise<Product[]>
  loadRecent(limit?: number): Promise<Transaction[]>
  loadHistory(productId: string): Promise<Transaction[]>
  loadTodaySales(): Promise<TodaySales>
  createProduct(input: ProductInput, initialStock: number): Promise<void>
  updateProduct(id: string, input: ProductInput): Promise<void>
  setStatus(id: string, status: Product['status']): Promise<void>
  restock(id: string, quantity: number, note: string): Promise<void>
}

export const localDay = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
