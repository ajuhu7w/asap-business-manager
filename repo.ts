import type { DashboardMoney, InvoiceDetail, InvoiceDraft, InvoiceForm, InvoiceSummary, PaymentInput, Business, Currency, CurrencySettings, ContactInput, Customer, CustomerInput, CustomerInvoice, Product, ProductInput, SaleInput, SaleResult, TodaySales, Transaction } from './types'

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
  /** Takes stock out (damaged, lost…). Recorded as an adjustment with the reason. */
  removeStock(id: string, quantity: number, reason: string): Promise<void>
  /** Erases a product that was never used; otherwise archives it so history is kept. */
  deleteProduct(id: string): Promise<'deleted' | 'archived'>
  loadBusiness(): Promise<Business>
  loadCurrency(): Promise<CurrencySettings>
  /** Only owners may change rates (checked by the database). */
  saveCurrency(input: { defaultCurrency: Currency; usd: number | null; eur: number | null }): Promise<void>
  loadCustomers(): Promise<Customer[]>
  /** Creates (no id) or updates a company / individual customer. Returns its id. */
  saveCustomer(input: CustomerInput, id?: string): Promise<string>
  saveContact(customerId: string, input: ContactInput, id?: string): Promise<void>
  loadCustomerInvoices(customerId: string): Promise<CustomerInvoice[]>
  /** Saves a paid sale as a receipt: lowers stock, numbers the receipt and records the payment in one database transaction. */
  createSale(input: SaleInput): Promise<SaleResult>
  loadInvoices(): Promise<InvoiceSummary[]>
  loadInvoice(id: string): Promise<InvoiceDetail>
  /** Numbers the invoice and takes stock, in one database transaction. Returns the new id. */
  createInvoice(form: InvoiceForm): Promise<string>
  loadDrafts(): Promise<InvoiceDraft[]>
  saveDraft(form: InvoiceForm, id?: string): Promise<string>
  deleteDraft(id: string): Promise<void>
  addPayment(invoiceId: string, input: PaymentInput): Promise<void>
  /** Cancels the invoice and puts its stock back. Kept on record with the reason. */
  voidInvoice(id: string, reason: string): Promise<void>
  markSent(id: string): Promise<void>
  /** from/to are YYYY-MM-DD, inclusive */
  loadDashboard(from: string, to: string): Promise<DashboardMoney>
}

export const localDay = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
