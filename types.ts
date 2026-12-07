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
  /** optional fixed prices in other currencies; null = convert from SRD at today's rate */
  priceUsd: number | null
  priceEur: number | null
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
  /** email of the person who made the change */
  by?: string
}

export type PageKey =
  | 'dashboard' | 'pos' | 'inventory' | 'orders' | 'customers'
  | 'invoices' | 'expenses' | 'reports' | 'settings'
  | 'product-new' | 'product-edit'
  | 'invoice-new' | 'invoice-view'

export interface ProductInput {
  name: string
  sku: string
  category: string
  description: string
  /** existing URL, a new image as data URL, or null */
  image: string | null
  costPrice: number
  sellingPrice: number
  priceUsd: number | null
  priceEur: number | null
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
  email: string
  kkf: string
  vatNumber: string
  bankDetails: string
  logo: string | null
  dueDays: number
}

export type CustomerKind = 'company' | 'person'

export interface Contact {
  id: string
  firstName: string
  lastName: string
  /** full name, as shown everywhere */
  name: string
  position: string
  phone: string
  email: string
}

export interface Customer {
  id: string
  kind: CustomerKind
  name: string
  address: string
  phone: string
  email: string
  registrationNo: string
  taxId: string
  contacts: Contact[]
}

export interface CustomerInput {
  kind: CustomerKind
  name: string
  address: string
  phone: string
  email: string
  registrationNo: string
  taxId: string
}

export interface ContactInput { firstName: string; lastName: string; position: string; phone: string; email: string }

export interface CustomerInvoice {
  id: string
  number: string
  kind: 'invoice' | 'receipt'
  date: string
  dueDate: string | null
  currency: string
  total: number
  paid: number
  status: 'unpaid' | 'paid' | 'void'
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

export type Currency = 'SRD' | 'USD' | 'EUR'

export interface RateEntry { id: string; currency: 'USD' | 'EUR'; rate: number; date: string; by?: string }

export interface CurrencySettings {
  defaultCurrency: Currency
  /** SRD for 1 USD / 1 EUR */
  usd: number | null
  eur: number | null
  updatedAt: string | null
  history: RateEntry[]
  /** false until the Stage 3 database change is applied */
  historyAvailable: boolean
}

/* ---------- invoices ---------- */
export type InvoiceTab = 'all' | 'drafts' | 'sent' | 'partial' | 'paid' | 'overdue' | 'cancelled'

export interface InvoiceLine {
  productId: string | null
  description: string
  qty: number
  unitPrice: number
}

/** What the invoice form holds. Also stored as-is for drafts. */
export interface InvoiceForm {
  customerId: string
  contactId: string
  issueDate: string
  dueDate: string
  currency: Currency
  language: 'nl' | 'en'
  lines: InvoiceLine[]
  discount: number
  taxRate: number
  notes: string
}

export interface InvoiceDraft { id: string; updatedAt: string; form: InvoiceForm }

export interface InvoiceSummary {
  id: string
  number: string
  customerId: string | null
  customerName: string
  contactName: string
  contactPhone: string
  issueDate: string
  dueDate: string | null
  currency: Currency
  fxRate: number
  total: number
  paid: number
  status: 'unpaid' | 'paid' | 'void'
  sentAt: string | null
  createdAt: string
}

export interface InvoicePayment {
  id: string
  /** in the invoice currency */
  amount: number
  paidAt: string
  method: string
  note: string
  /** what the customer actually paid, if it was another currency */
  currency: Currency | null
  amountOriginal: number | null
  payRateSrd: number | null
  invRateSrd: number | null
}

export interface InvoiceDetail extends InvoiceSummary {
  customerAddress: string
  contactId: string | null
  language: 'nl' | 'en'
  subtotal: number
  discount: number
  taxRate: number
  taxAmount: number
  notes: string
  voidReason: string
  lines: (InvoiceLine & { lineTotal: number })[]
  payments: InvoicePayment[]
}

export interface PaymentInput {
  currency: Currency
  amount: number
  /** SRD per 1 unit of the payment currency / invoice currency (ignored for SRD) */
  payRateSrd: number | null
  invRateSrd: number | null
  method: PayMethod
  note: string
  date: string
}

export interface DashboardMoney {
  /** all amounts in SRD, converted with the rate saved on each invoice / expense */
  sales: number
  salesCount: number
  expenses: number
  debt: number
  overdueCount: number
  payments: { id: string; date: string; number: string; customer: string; amount: number; currency: string }[]
}
