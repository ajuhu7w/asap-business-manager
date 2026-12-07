import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { DashboardMoney, InvoiceDetail, InvoiceDraft, InvoiceForm, InvoiceSummary, PaymentInput, Business, Currency, CurrencySettings, ContactInput, Customer, CustomerInput, CustomerInvoice, PageKey, Product, ProductInput, SaleInput, SaleResult, TodaySales, Transaction } from './types'
import type { Repo } from './repo'
import { DEFAULT_CATEGORIES } from './sample'

/* ---------- session (who is signed in, which business) ---------- */
export interface SessionInfo {
  mode: 'live' | 'demo'
  email: string
  businessName: string
  signOut: () => void
}
const SessionContext = createContext<SessionInfo | null>(null)
export const SessionProvider = ({ value, children }: { value: SessionInfo; children: ReactNode }) =>
  <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
export function useSession() {
  const ctx = useContext(SessionContext)
  if (!ctx) throw new Error('useSession must be used inside SessionProvider')
  return ctx
}

/* ---------- data ---------- */
interface StoreValue {
  loading: boolean
  loadError: string | null
  products: Product[]
  recent: Transaction[]
  todaySales: TodaySales
  categories: string[]
  business: Business | null
  currency: CurrencySettings | null
  saveCurrency: (input: { defaultCurrency: Currency; usd: number | null; eur: number | null }) => Promise<void>
  customers: Customer[]
  completeSale: (input: SaleInput) => Promise<SaleResult>
  loadInvoices: () => Promise<InvoiceSummary[]>
  loadInvoice: (id: string) => Promise<InvoiceDetail>
  createInvoice: (form: InvoiceForm) => Promise<string>
  loadDrafts: () => Promise<InvoiceDraft[]>
  saveDraft: (form: InvoiceForm, id?: string) => Promise<string>
  deleteDraft: (id: string) => Promise<void>
  addPayment: (invoiceId: string, input: PaymentInput) => Promise<void>
  voidInvoice: (id: string, reason: string) => Promise<void>
  markSent: (id: string) => Promise<void>
  loadDashboard: (from: string, to: string) => Promise<DashboardMoney>
  saveCustomer: (input: CustomerInput, id?: string) => Promise<string>
  saveContact: (customerId: string, input: ContactInput, id?: string) => Promise<void>
  loadCustomerInvoices: (customerId: string) => Promise<CustomerInvoice[]>
  reload: () => Promise<void>
  loadHistory: (productId: string) => Promise<Transaction[]>
  addProduct: (input: ProductInput, initialStock: number) => Promise<void>
  updateProduct: (id: string, input: ProductInput) => Promise<void>
  restock: (id: string, quantity: number, note: string) => Promise<void>
  removeStock: (id: string, quantity: number, reason: string) => Promise<void>
  deleteProduct: (id: string) => Promise<'deleted' | 'archived'>
  setStatus: (id: string, status: Product['status']) => Promise<void>
}

const StoreContext = createContext<StoreValue | null>(null)

export function StoreProvider({ repo, children }: { repo: Repo; children: ReactNode }) {
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [products, setProducts] = useState<Product[]>([])
  const [recent, setRecent] = useState<Transaction[]>([])
  const [todaySales, setTodaySales] = useState<TodaySales>({ amount: 0, count: 0 })
  const [business, setBusiness] = useState<Business | null>(null)
  const [currency, setCurrency] = useState<CurrencySettings | null>(null)
  const [customers, setCustomers] = useState<Customer[]>([])

  const reload = useCallback(async () => {
    try {
      const [p, r, t, b, c, x] = await Promise.all([repo.loadProducts(), repo.loadRecent(7), repo.loadTodaySales(), repo.loadBusiness(), repo.loadCustomers(), repo.loadCurrency()])
      setProducts(p); setRecent(r); setTodaySales(t); setBusiness(b); setCustomers(c); setCurrency(x); setLoadError(null)
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }, [repo])

  useEffect(() => { reload() }, [reload])

  const categories = useMemo(() => {
    const set = new Set(DEFAULT_CATEGORIES)
    products.forEach(p => p.category && set.add(p.category))
    return [...set].sort((a, b) => a.localeCompare(b))
  }, [products])

  const value = useMemo<StoreValue>(() => ({
    loading, loadError, products, recent, todaySales, categories, business, customers, currency, reload,
    saveCurrency: async input => { await repo.saveCurrency(input); setCurrency(await repo.loadCurrency()) },
    completeSale: async input => { const res = await repo.createSale(input); await reload(); return res },
    saveCustomer: async (input, id) => { const r = await repo.saveCustomer(input, id); setCustomers(await repo.loadCustomers()); return r },
    saveContact: async (cid, input, id) => { await repo.saveContact(cid, input, id); setCustomers(await repo.loadCustomers()) },
    loadCustomerInvoices: id => repo.loadCustomerInvoices(id),
    loadInvoices: () => repo.loadInvoices(),
    loadInvoice: id => repo.loadInvoice(id),
    createInvoice: async form => { const id = await repo.createInvoice(form); await reload(); return id },
    loadDrafts: () => repo.loadDrafts(),
    saveDraft: (form, id) => repo.saveDraft(form, id),
    deleteDraft: id => repo.deleteDraft(id),
    addPayment: async (id, input) => { await repo.addPayment(id, input); await reload() },
    voidInvoice: async (id, reason) => { await repo.voidInvoice(id, reason); await reload() },
    markSent: id => repo.markSent(id),
    loadDashboard: (from, to) => repo.loadDashboard(from, to),
    loadHistory: id => repo.loadHistory(id),
    addProduct: async (input, initialStock) => { await repo.createProduct(input, initialStock); await reload() },
    updateProduct: async (id, input) => { await repo.updateProduct(id, input); await reload() },
    restock: async (id, qty, note) => { await repo.restock(id, qty, note); await reload() },
    removeStock: async (id, qty, reason) => { await repo.removeStock(id, qty, reason); await reload() },
    deleteProduct: async id => { const r = await repo.deleteProduct(id); await reload(); return r },
    setStatus: async (id, status) => {
      setProducts(ps => ps.map(p => (p.id === id ? { ...p, status } : p)))
      try { await repo.setStatus(id, status) } finally { await reload() }
    },
  }), [loading, loadError, products, recent, todaySales, categories, business, customers, currency, reload, repo])

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

export function useStore() {
  const ctx = useContext(StoreContext)
  if (!ctx) throw new Error('useStore must be used inside StoreProvider')
  return ctx
}

export const errorText = (e: unknown) => {
  const m = e instanceof Error ? e.message : String(e)
  if (/failed to fetch|network/i.test(m)) return 'No connection. Check your internet and try again.'
  const short = m.match(/INSUFFICIENT_STOCK\|([^|]+)\|([\d.]+)/)
  if (short) return `Not enough stock for ${short[1]}: only ${Number(short[2])} left.`
  if (/INSUFFICIENT_STOCK|NEGATIVE_STOCK/.test(m)) return 'Stock cannot go below 0.'
  if (/NO_ITEMS/.test(m)) return 'Add at least one line.'
  const over = m.match(/OVERPAYMENT\|([\d.]+)/)
  if (over) return `That is more than what is still open (${Number(over[1]).toFixed(2)}).`
  if (/FX_NOT_READY/.test(m)) return 'Payments in another currency work after the database update for this version. For now, record it in the invoice currency.'
  if (/CLIENT_REQUIRED/.test(m)) return 'Choose a customer.'
  if (/BAD_CONTACT/.test(m)) return 'That contact person does not belong to this customer.'
  if (/BAD_RATE/.test(m)) return 'Enter the exchange rate used for this payment.'
  if (/INVOICE_VOID/.test(m)) return 'This invoice is cancelled.'
  if (/NOT_ALLOWED|permission|row-level security/i.test(m)) return 'You are not allowed to do this.'
  if (/supplier_url/i.test(m)) return 'The order link must start with http:// or https://'
  return m
}

/* ---------- navigation ---------- */
const PAGES: PageKey[] = ['dashboard', 'pos', 'inventory', 'orders', 'customers', 'invoices', 'expenses', 'reports', 'settings', 'product-new', 'product-edit', 'invoice-new', 'invoice-view']

interface NavValue {
  page: PageKey
  editingId: string | null
  search: string
  go: (page: PageKey, opts?: { editingId?: string; search?: string }) => void
}

const NavContext = createContext<NavValue | null>(null)

/** Hash looks like #inventory or #invoice-view=<id>, so a refresh reopens the same invoice. */
const readHash = (): { page: PageKey; id: string | null } => {
  const [h, id] = window.location.hash.replace('#', '').split('=') as [PageKey, string | undefined]
  if (!PAGES.includes(h) || h === 'product-edit') return { page: 'inventory', id: null }
  if (h === 'invoice-view' && !id) return { page: 'invoices', id: null }
  return { page: h, id: id ? decodeURIComponent(id) : null }
}

export function NavProvider({ children }: { children: ReactNode }) {
  const [page, setPage] = useState<PageKey>(() => readHash().page)
  const [editingId, setEditingId] = useState<string | null>(() => readHash().id)
  const [search, setSearch] = useState('')

  const go = useCallback<NavValue['go']>((next, opts) => {
    setPage(next)
    setEditingId(opts?.editingId ?? null)
    if (opts?.search !== undefined) setSearch(opts.search)
    const keepId = (next === 'invoice-view' || next === 'invoice-new') && opts?.editingId && !opts.editingId.startsWith('dup:')
    const hash = keepId ? `#${next}=${encodeURIComponent(opts!.editingId!)}` : `#${next}`
    try { if (window.location.hash !== hash) window.history.pushState(null, '', hash) } catch { /* ignore */ }
    window.scrollTo(0, 0)
  }, [])

  useEffect(() => {
    const onNav = () => { const r = readHash(); setPage(r.page); setEditingId(r.id); window.scrollTo(0, 0) }
    window.addEventListener('popstate', onNav)
    window.addEventListener('hashchange', onNav)
    return () => { window.removeEventListener('popstate', onNav); window.removeEventListener('hashchange', onNav) }
  }, [])

  const value = useMemo(() => ({ page, editingId, search, go }), [page, editingId, search, go])
  return <NavContext.Provider value={value}>{children}</NavContext.Provider>
}

export function useNav() {
  const ctx = useContext(NavContext)
  if (!ctx) throw new Error('useNav must be used inside NavProvider')
  return ctx
}

/* ---------- toast ---------- */
interface ToastValue { notify: (message: string, tone?: 'error') => void }
const ToastContext = createContext<ToastValue | null>(null)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ message: string; tone?: 'error' } | null>(null)
  useEffect(() => {
    if (!toast) return
    const t = window.setTimeout(() => setToast(null), toast.tone === 'error' ? 5000 : 2800)
    return () => window.clearTimeout(t)
  }, [toast])
  const notify = useCallback((message: string, tone?: 'error') => setToast({ message, tone }), [])
  return (
    <ToastContext.Provider value={{ notify }}>
      {children}
      <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-6 z-[60] flex justify-center px-4">
        {toast && (
          <div className={`max-w-md rounded-lg px-4 py-3 text-sm font-medium text-white shadow-lg ${toast.tone === 'error' ? 'bg-brand' : 'bg-ink'}`}>{toast.message}</div>
        )}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used inside ToastProvider')
  return ctx.notify
}
