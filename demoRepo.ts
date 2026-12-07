import type { CurrencySettings, Customer, InvoiceDetail, InvoiceDraft, Product, Transaction } from './types'
import { SAMPLE_BUSINESS, SAMPLE_CUSTOMERS, SAMPLE_PRODUCTS, SAMPLE_TRANSACTIONS } from './sample'
import type { Repo } from './repo'
import { uid } from './format'

/** Sample data kept in memory. Used for the preview; resets on reload. */
export function createDemoRepo(): Repo {
  let products: Product[] = SAMPLE_PRODUCTS.map(p => ({ ...p }))
  let transactions: Transaction[] = SAMPLE_TRANSACTIONS.map(t => ({ ...t }))
  let customers: Customer[] = SAMPLE_CUSTOMERS.map(c => ({ ...c, contacts: [...c.contacts] }))
  let receiptNo = 1
  let invoiceNo = 13
  let drafts: InvoiceDraft[] = []
  const day = (offset: number) => { const d = new Date(); d.setDate(d.getDate() + offset); return d.toISOString().slice(0, 10) }
  const mk = (id: string, number: string, customerId: string, customerName: string, contactName: string, contactPhone: string,
    issue: number, due: number, currency: 'SRD' | 'USD' | 'EUR', fxRate: number, lines: { description: string; qty: number; unitPrice: number }[],
    paid: number, status: 'unpaid' | 'paid' | 'void', sent: boolean): InvoiceDetail => {
    const full = lines.map(l => ({ ...l, productId: null, lineTotal: Math.round(l.qty * l.unitPrice * 100) / 100 }))
    const total = full.reduce((a, l) => a + l.lineTotal, 0)
    return { id, number, customerId, customerName, contactName, contactPhone, issueDate: day(issue), dueDate: day(due), currency, fxRate, total, paid, status,
      sentAt: sent ? new Date().toISOString() : null, createdAt: new Date().toISOString(), customerAddress: '', contactId: null, language: 'nl',
      subtotal: total, discount: 0, taxRate: 0, taxAmount: 0, notes: '', voidReason: status === 'void' ? 'Wrong customer' : '', lines: full,
      payments: paid ? [{ id: uid(), amount: paid, paidAt: new Date(day(issue + 5)).toISOString(), method: 'bank', note: '', currency: null, amountOriginal: null, payRateSrd: null, invRateSrd: null }] : [] }
  }
  let invoices: InvoiceDetail[] = [
    mk('i1', 'INV-0012', 'c1', 'Suralco Office Park', 'Ravi Jairam', '+597 8000001', -16, 14, 'SRD', 1, [{ description: 'Annual inspection – 24 extinguishers', qty: 24, unitPrice: 85 }, { description: 'ABC Powder Extinguisher 6 kg', qty: 4, unitPrice: 450 }], 0, 'unpaid', true),
    mk('i2', 'INV-0011', 'c2', 'Hotel Torarica', '', '+597 8000002', -40, -10, 'USD', 37.5, [{ description: 'CO₂ Extinguisher 5 kg', qty: 6, unitPrice: 21 }], 50, 'unpaid', true),
    mk('i3', 'INV-0010', 'c3', 'Bakkerij De Vries', 'Jan de Vries', '+597 8000004', -55, -25, 'SRD', 1, [{ description: 'Fire blanket 1.2 × 1.2 m', qty: 3, unitPrice: 160 }], 480, 'paid', true),
    mk('i4', 'INV-0009', 'c4', 'Shanti Ramdin', '', '+597 8000005', -60, -30, 'EUR', 40.25, [{ description: 'Smoke detector', qty: 2, unitPrice: 12 }], 0, 'void', false),
  ]
  let currency: CurrencySettings = {
    defaultCurrency: 'SRD', usd: 37.5, eur: 40.25, updatedAt: new Date(Date.now() - 3 * 864e5).toISOString(), historyAvailable: true,
    history: [
      { id: 'r1', currency: 'USD', rate: 37.5, date: new Date(Date.now() - 3 * 864e5).toISOString(), by: 'demo@asap.sr' },
      { id: 'r2', currency: 'EUR', rate: 40.25, date: new Date(Date.now() - 3 * 864e5).toISOString(), by: 'demo@asap.sr' },
      { id: 'r3', currency: 'USD', rate: 36.8, date: new Date(Date.now() - 20 * 864e5).toISOString(), by: 'demo@asap.sr' },
    ],
  }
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
  
    async removeStock(id, quantity, reason) {
      await wait()
      const p = products.find(x => x.id === id)
      if (!p) throw new Error('Product not found')
      if (p.stock - quantity < 0) throw new Error('NEGATIVE_STOCK')
      products = products.map(x => (x.id === id ? { ...x, stock: x.stock - quantity } : x))
      transactions = [{ id: uid(), type: 'adjust', productId: id, productName: p.name, change: -quantity, quantity, amount: quantity * p.costPrice, date: new Date().toISOString(), reference: reason, by: 'demo@asap.sr' }, ...transactions]
    },
    async deleteProduct(id) {
      await wait()
      if (transactions.some(t => t.productId === id)) {
        products = products.map(x => (x.id === id ? { ...x, status: 'archived' } : x))
        return 'archived'
      }
      products = products.filter(x => x.id !== id)
      return 'deleted'
    },
    async loadCurrency() { return { ...currency, history: [...currency.history] } },
    async saveCurrency(input) {
      await wait()
      const now = new Date().toISOString()
      const add: CurrencySettings['history'] = []
      if (input.usd && input.usd !== currency.usd) add.push({ id: uid(), currency: 'USD', rate: input.usd, date: now, by: 'demo@asap.sr' })
      if (input.eur && input.eur !== currency.eur) add.push({ id: uid(), currency: 'EUR', rate: input.eur, date: now, by: 'demo@asap.sr' })
      currency = { ...currency, ...input, updatedAt: add.length ? now : currency.updatedAt, history: [...add, ...currency.history] }
    },
    async loadBusiness() { return { ...SAMPLE_BUSINESS } },
    async loadCustomers() { return customers.map(c => ({ ...c, contacts: [...c.contacts] })) },
    async saveCustomer(input, id) {
      await wait()
      if (id) { customers = customers.map(c => (c.id === id ? { ...c, ...input } : c)); return id }
      const nid = uid(); customers = [...customers, { ...input, id: nid, contacts: [] }]; return nid
    },
    async saveContact(customerId, input, id) {
      await wait()
      const contact = { ...input, id: id ?? uid(), name: `${input.firstName} ${input.lastName}`.trim() }
      customers = customers.map(c => (c.id !== customerId ? c
        : { ...c, contacts: id ? c.contacts.map(k => (k.id === id ? contact : k)) : [...c.contacts, contact] }))
    },
    async loadCustomerInvoices(customerId) {
      await wait()
      return customerId === 'c1' ? [
        { id: 'i1', number: 'INV-0012', kind: 'invoice', date: '2026-11-20', dueDate: '2026-12-20', currency: 'SRD', total: 4520, paid: 0, status: 'unpaid' },
        { id: 'i2', number: 'INV-0007', kind: 'invoice', date: '2026-10-02', dueDate: '2026-11-01', currency: 'USD', total: 380, paid: 380, status: 'paid' },
      ] : []
    },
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
      else if (customerName && c.saveAsNew) customers = [...customers, { id: uid(), kind: 'person', name: customerName, address: '', phone: c.phone, email: '', registrationNo: '', taxId: '', contacts: [] }]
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
  
    async loadInvoices() { await wait(); return invoices.map(({ lines: _l, payments: _p, ...x }) => ({ ...x })) },
    async loadInvoice(id) {
      await wait()
      const inv = invoices.find(i => i.id === id)
      if (!inv) throw new Error('Invoice not found')
      return { ...inv, lines: [...inv.lines], payments: [...inv.payments] }
    },
    async createInvoice(f) {
      await wait()
      const c = customers.find(x => x.id === f.customerId)
      if (!c) throw new Error('CLIENT_REQUIRED')
      for (const l of f.lines) {
        const p = l.productId ? products.find(x => x.id === l.productId) : undefined
        if (p && p.trackStock && p.stock < l.qty) throw new Error(`INSUFFICIENT_STOCK|${p.name}|${p.stock}`)
      }
      const number = `INV-${String(invoiceNo++).padStart(4, '0')}`
      const id = uid()
      for (const l of f.lines) {
        const p = l.productId ? products.find(x => x.id === l.productId) : undefined
        if (!p || !p.trackStock) continue
        products = products.map(x => (x.id === p.id ? { ...x, stock: x.stock - l.qty } : x))
        transactions = [{ id: uid(), type: 'sale', productId: p.id, productName: p.name, change: -l.qty, quantity: l.qty, amount: l.qty * l.unitPrice, date: new Date().toISOString(), reference: `Sale ${number}`, customer: c.name }, ...transactions]
      }
      const lines = f.lines.map(l => ({ ...l, lineTotal: Math.round(l.qty * l.unitPrice * 100) / 100 }))
      const subtotal = lines.reduce((a, l) => a + l.lineTotal, 0)
      const discount = Math.min(f.discount, subtotal)
      const taxAmount = Math.round((subtotal - discount) * f.taxRate) / 100
      const contact = c.contacts.find(k => k.id === f.contactId)
      const fxRate = f.currency === 'SRD' ? 1 : (f.currency === 'USD' ? currency.usd : currency.eur) ?? 1
      invoices = [{ id, number, customerId: c.id, customerName: c.name, contactName: contact?.name ?? '', contactPhone: contact?.phone || c.phone,
        issueDate: f.issueDate, dueDate: f.dueDate || null, currency: f.currency, fxRate, total: subtotal - discount + taxAmount, paid: 0, status: 'unpaid',
        sentAt: null, createdAt: new Date().toISOString(), customerAddress: c.address, contactId: contact?.id ?? null, language: f.language,
        subtotal, discount, taxRate: f.taxRate, taxAmount, notes: f.notes, voidReason: '', lines, payments: [] }, ...invoices]
      return id
    },
    async loadDrafts() { return drafts.map(d => ({ ...d })) },
    async saveDraft(form, id) {
      const nid = id ?? uid()
      drafts = [{ id: nid, updatedAt: new Date().toISOString(), form }, ...drafts.filter(d => d.id !== nid)]
      return nid
    },
    async deleteDraft(id) { drafts = drafts.filter(d => d.id !== id) },
    async addPayment(invoiceId, p) {
      await wait()
      const inv = invoices.find(i => i.id === invoiceId)
      if (!inv) throw new Error('Invoice not found')
      if (inv.status === 'void') throw new Error('INVOICE_VOID')
      const same = p.currency === inv.currency
      const pay = same ? 1 : p.currency === 'SRD' ? 1 : p.payRateSrd ?? 0
      const invr = same ? 1 : inv.currency === 'SRD' ? 1 : p.invRateSrd ?? 0
      if (!(pay > 0) || !(invr > 0)) throw new Error('BAD_RATE')
      let amount = Math.round(p.amount * pay / invr * 100) / 100
      const open = Math.round((inv.total - inv.paid) * 100) / 100
      if (amount > open && amount - open <= 0.05) amount = open
      if (amount > open) throw new Error(`OVERPAYMENT|${open}`)
      const paid = inv.paid + amount
      invoices = invoices.map(i => (i.id !== invoiceId ? i : { ...i, paid, status: paid >= i.total ? 'paid' : 'unpaid',
        payments: [...i.payments, { id: uid(), amount, paidAt: new Date(p.date + 'T12:00:00').toISOString(), method: p.method, note: p.note,
          currency: p.currency, amountOriginal: p.amount, payRateSrd: same ? null : pay, invRateSrd: same ? null : invr }] }))
    },
    async voidInvoice(id, reason) {
      await wait()
      invoices = invoices.map(i => (i.id === id ? { ...i, status: 'void', voidReason: reason } : i))
    },
    async loadDashboard(from, to) {
      await wait()
      const today = new Date().toISOString().slice(0, 10)
      const live = invoices.filter(i => i.status !== 'void')
      const inRange = live.filter(i => i.issueDate >= from && i.issueDate <= to)
      const open = invoices.filter(i => i.status === 'unpaid')
      const pays = invoices.flatMap(i => i.payments.map(p => ({ id: p.id, date: p.paidAt, number: i.number, customer: i.customerName, amount: p.amount, currency: i.currency })))
        .sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6)
      return {
        sales: inRange.reduce((a, i) => a + i.total * i.fxRate, 0), salesCount: inRange.length,
        expenses: from <= today ? 1850 : 0,
        debt: open.reduce((a, i) => a + (i.total - i.paid) * i.fxRate, 0),
        overdueCount: open.filter(i => i.dueDate && i.dueDate < today).length, payments: pays,
      }
    },
    async markSent(id) { invoices = invoices.map(i => (i.id === id ? { ...i, sentAt: i.sentAt ?? new Date().toISOString() } : i)) },
  }
}
