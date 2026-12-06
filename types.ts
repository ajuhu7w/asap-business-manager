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

export type PayMethod = 'cash' | 'card' | 'bank' | 'other'

export interface Business {
  name: string
  phone: string
  address: string
  footer: string
  language: 'nl' | 'en'
  taxRate: number
}

export interface Customer {
  id: string
  name: string
  phone: string
  contacts: { id: string; name: string; phone: string }[]
}

export interface SaleLine { productId: string; name: string; qty: number; unitPrice: number }

export interface SaleInput {
  lines: SaleLine[]
  discount: number
  method: PayMethod
  customer: { companyId?: string; contactId?: string; name: string; phone: string; saveAsNew: boolean }
}

export interface SaleResult {
  id: string
  number: string
  date: string
  lines: SaleLine[]
  subtotal: number
  discount: number
  taxRate: number
  taxAmount: number
  total: number
  method: PayMethod
  customerName: string
  phone: string
}
