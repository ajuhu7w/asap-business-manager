export type ProductStatus = 'active' | 'archived'

export interface Product {
  id: string
  name: string
  sku: string
  category: string
  description: string
  image: string | null
  costPrice: number
  sellingPrice: number
  stock: number
  minStock: number
  trackStock: boolean
  supplierName: string
  supplierUrl: string
  status: ProductStatus
  createdAt: string
}

export type TransactionType = 'sale' | 'restock' | 'adjust'

export interface Transaction {
  id: string
  date: string
  type: TransactionType
  productId: string
  productName: string
  /** signed change in stock: negative for sales */
  change: number
  quantity: number
  amount: number
  reference: string
  customer?: string
}

export type PageKey =
  | 'dashboard' | 'pos' | 'inventory' | 'orders' | 'customers'
  | 'invoices' | 'expenses' | 'reports' | 'settings'
  | 'product-new' | 'product-edit'

export interface ProductInput {
  name: string
  sku: string
  category: string
  description: string
  /** existing URL, a new image as data URL, or null */
  image: string | null
  costPrice: number
  sellingPrice: number
  minStock: number
  supplierName: string
  supplierUrl: string
}

export interface TodaySales { amount: number; count: number }
