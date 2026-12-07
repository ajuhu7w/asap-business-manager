/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabase } from './supabase'
import type { Business, Currency, CurrencySettings, Customer, InvoiceDetail, InvoiceDraft, InvoiceForm, InvoicePayment, InvoiceSummary, Product, ProductInput, Transaction } from './types'
import { localDay, type Repo } from './repo'

/* Column names in the shared ASAP database (also used by ASAP Invoicing). */
interface ProductRow {
  id: string
  name: string
  sku: string | null
  category: string | null
  description: string | null
  image_url: string | null
  price_srd: number | string | null
  price_usd: number | string | null
  price_eur: number | string | null
  cost_srd: number | string | null
  stock_qty: number | string
  low_stock_at: number | string
  track_stock: boolean
  supplier_name: string | null
  supplier_url: string | null
  active: boolean
  created_at: string
}

interface MovementRow {
  id: string
  product_id: string
  change: number | string
  reason: 'sale' | 'restock' | 'adjust' | 'void' | 'purchase'
  note: string | null
  created_at: string
  created_by: string | null
  invoice_id: string | null
  invoices: { number: string; client_name: string | null } | null
  purchases: { supplier_name: string } | null
  products: { name: string; cost_srd: number | string | null } | null
}

const num = (v: unknown) => Number(v ?? 0) || 0

interface CompanyRow {
  id: string; name: string; kind?: string | null; address: string | null; phone: string | null; email: string | null
  registration_no?: string | null; tax_id?: string | null
  contacts: { id: string; name: string | null; first_name?: string | null; last_name?: string | null; position: string | null; phone: string | null; email: string | null }[] | null
}

const toCustomer = (c: CompanyRow): Customer => ({
  id: c.id, kind: c.kind === 'person' ? 'person' : 'company', name: c.name, address: c.address ?? '', phone: c.phone ?? '', email: c.email ?? '',
  registrationNo: c.registration_no ?? '', taxId: c.tax_id ?? '',
  contacts: (c.contacts ?? []).map(k => {
    const full = (k.name ?? '').trim()
    const first = k.first_name ?? full.split(' ')[0] ?? ''
    const last = k.last_name ?? full.slice(first.length).trim()
    return { id: k.id, firstName: first, lastName: last, name: full || `${first} ${last}`.trim(), position: k.position ?? '', phone: k.phone ?? '', email: k.email ?? '' }
  }).sort((a, b) => a.name.localeCompare(b.name)),
})

const toProduct = (r: ProductRow): Product => ({
  id: r.id,
  name: r.name,
  sku: r.sku ?? '',
  category: r.category ?? '',
  description: r.description ?? '',
  image: r.image_url,
  costPrice: num(r.cost_srd),
  sellingPrice: num(r.price_srd),
  priceUsd: r.price_usd == null ? null : num(r.price_usd),
  priceEur: r.price_eur == null ? null : num(r.price_eur),
  stock: num(r.stock_qty),
  minStock: num(r.low_stock_at),
  trackStock: r.track_stock,
  supplierName: r.supplier_name ?? '',
  supplierUrl: r.supplier_url ?? '',
  status: r.active ? 'active' : 'archived',
  createdAt: r.created_at,
})

const MOVEMENT_SELECT =
  'id,product_id,change,reason,note,created_at,created_by,invoice_id,invoices(number,client_name),purchases(supplier_name),products(name,cost_srd)'

function fail(error: { message: string } | null): asserts error is null {
  if (error) throw new Error(error.message)
}

async function dataUrlToBlob(dataUrl: string) {
  return (await fetch(dataUrl)).blob()
}

export function createSupabaseRepo(orgId: string): Repo {
  let business: Business | null = null
  let legacyCustomers = false
  let draftsInDb = true
  const localDrafts = {
    key: `asap-drafts-${orgId}`,
    read(): InvoiceDraft[] { try { return JSON.parse(localStorage.getItem(this.key) || '[]') } catch { return [] } },
    write(list: InvoiceDraft[]) { try { localStorage.setItem(this.key, JSON.stringify(list)) } catch { /* storage blocked */ } },
    save(form: InvoiceForm, id?: string) {
      const list = this.read(); const nid = id ?? crypto.randomUUID(); const now = new Date().toISOString()
      this.write([{ id: nid, updatedAt: now, form }, ...list.filter(d => d.id !== nid)]); return nid
    },
    remove(id: string) { this.write(this.read().filter(d => d.id !== id)) },
  }
  let members: Map<string, string> | null = null
  async function memberEmails() {
    if (members) return members
    const { data } = await supabase.from('org_members').select('user_id,email').eq('org_id', orgId)
    members = new Map((data ?? []).map(m => [m.user_id as string, (m.email as string | null) ?? '']))
    return members
  }

  async function uploadImage(productId: string, image: string | null): Promise<string | null | undefined> {
    if (image === null) return null
    if (!image.startsWith('data:')) return undefined // unchanged existing URL
    const blob = await dataUrlToBlob(image)
    const path = `${orgId}/${productId}-${Date.now()}.jpg`
    const { error } = await supabase.storage.from('product-images').upload(path, blob, { contentType: 'image/jpeg' })
    fail(error)
    return supabase.storage.from('product-images').getPublicUrl(path).data.publicUrl
  }

  const columns = (i: ProductInput) => ({
    name: i.name,
    sku: i.sku || null,
    category: i.category || null,
    description: i.description || null,
    price_srd: i.sellingPrice,
    price_usd: i.priceUsd,
    price_eur: i.priceEur,
    cost_srd: i.costPrice || null,
    low_stock_at: i.minStock,
    supplier_name: i.supplierName || null,
    supplier_url: i.supplierUrl || null,
  })

  async function toTransactions(rows: MovementRow[]): Promise<Transaction[]> {
    const invoiceIds = [...new Set(rows.map(r => r.invoice_id).filter((x): x is string => !!x))]
    const lineTotals = new Map<string, number>()
    if (invoiceIds.length) {
      const { data, error } = await supabase.from('invoice_items').select('invoice_id,product_id,line_total').in('invoice_id', invoiceIds)
      fail(error)
      for (const l of data ?? []) {
        const key = `${l.invoice_id}|${l.product_id}`
        lineTotals.set(key, (lineTotals.get(key) ?? 0) + num(l.line_total))
      }
    }
    const who = await memberEmails()
    return rows.map(r => ({ ...toTransaction(r, lineTotals), by: r.created_by ? who.get(r.created_by) || undefined : undefined }))
  }

  function toTransaction(r: MovementRow, lineTotals: Map<string, number>): Transaction {
    {
      const change = num(r.change)
      const quantity = Math.abs(change)
      const name = r.products?.name ?? 'Deleted product'
      const base = { id: r.id, date: r.created_at, productId: r.product_id, productName: name, change, quantity }
      if (r.reason === 'sale') {
        return { ...base, type: 'sale', amount: lineTotals.get(`${r.invoice_id}|${r.product_id}`) ?? 0,
          reference: r.invoices ? `Sale ${r.invoices.number}` : 'Sale', customer: r.invoices?.client_name ?? undefined }
      }
      if (r.reason === 'adjust') {
        return { ...base, type: 'adjust', amount: quantity * num(r.products?.cost_srd), reference: r.note || 'Stock count correction' }
      }
      const reference = r.reason === 'void'
        ? `Returned from voided ${r.invoices?.number ?? 'invoice'}`
        : r.reason === 'purchase' ? `Purchase from ${r.purchases?.supplier_name ?? r.note ?? 'supplier'}` : r.note || 'Restock'
      return { ...base, type: change < 0 ? 'adjust' : 'restock', amount: quantity * num(r.products?.cost_srd), reference }
    }
  }

  return {
    mode: 'live',

    async loadProducts() {
      const { data, error } = await supabase.from('products').select('*').eq('org_id', orgId).order('name')
      fail(error)
      return (data as ProductRow[]).map(toProduct)
    },

    async loadRecent(limit = 7) {
      const { data, error } = await supabase.from('stock_movements').select(MOVEMENT_SELECT)
        .eq('org_id', orgId).order('created_at', { ascending: false }).limit(limit)
      fail(error)
      return toTransactions(data as unknown as MovementRow[])
    },

    async loadHistory(productId) {
      const { data, error } = await supabase.from('stock_movements').select(MOVEMENT_SELECT)
        .eq('product_id', productId).order('created_at', { ascending: false }).limit(10)
      fail(error)
      return toTransactions(data as unknown as MovementRow[])
    },

    async loadTodaySales() {
      const { data, error } = await supabase.from('invoices').select('total,currency,fx_rate')
        .eq('org_id', orgId).eq('issue_date', localDay()).neq('status', 'void')
      fail(error)
      const rows = data ?? []
      const amount = rows.reduce((s, r) => s + (r.currency === 'SRD' ? num(r.total) : num(r.total) * num(r.fx_rate)), 0)
      return { amount, count: rows.length }
    },

    async createProduct(input, initialStock) {
      const { data, error } = await supabase.from('products')
        .insert({ ...columns(input), org_id: orgId, track_stock: true, unit: 'pcs' }).select('id').single()
      fail(error)
      const id = (data as { id: string }).id
      const imageUrl = await uploadImage(id, input.image)
      if (imageUrl) {
        const r = await supabase.from('products').update({ image_url: imageUrl }).eq('id', id)
        fail(r.error)
      }
      if (initialStock > 0) {
        const r = await supabase.rpc('adjust_stock', { p_product: id, p_change: initialStock, p_reason: 'restock', p_note: 'Starting stock' })
        fail(r.error)
      }
    },

    async updateProduct(id, input) {
      const imageUrl = await uploadImage(id, input.image)
      const { error } = await supabase.from('products')
        .update({ ...columns(input), ...(imageUrl !== undefined ? { image_url: imageUrl } : {}) }).eq('id', id)
      fail(error)
    },

    async setStatus(id, status) {
      const { error } = await supabase.from('products').update({ active: status === 'active' }).eq('id', id)
      fail(error)
    },

    async restock(id, quantity, note) {
      const { error } = await supabase.rpc('adjust_stock', { p_product: id, p_change: quantity, p_reason: 'restock', p_note: note || null })
      fail(error)
    },
  
    async removeStock(id, quantity, reason) {
      const { error } = await supabase.rpc('adjust_stock', { p_product: id, p_change: -quantity, p_reason: 'adjust', p_note: reason })
      fail(error)
    },

    async deleteProduct(id) {
      const { data, error } = await supabase.rpc('delete_product', { p_id: id })
      fail(error)
      return data === 'deleted' ? 'deleted' : 'archived'
    },

    async loadCurrency() {
      const o = await supabase.from('organizations').select('default_currency,rate_usd,rate_eur,rates_updated_at').eq('id', orgId).single()
      fail(o.error)
      const h = await supabase.from('exchange_rates').select('id,currency,rate,created_at,created_by').eq('org_id', orgId)
        .order('created_at', { ascending: false }).limit(40)
      const who = h.error ? new Map<string, string>() : await memberEmails()
      return {
        defaultCurrency: (['SRD', 'USD', 'EUR'].includes(o.data.default_currency) ? o.data.default_currency : 'SRD') as Currency,
        usd: o.data.rate_usd == null ? null : num(o.data.rate_usd),
        eur: o.data.rate_eur == null ? null : num(o.data.rate_eur),
        updatedAt: o.data.rates_updated_at,
        historyAvailable: !h.error,
        history: h.error ? [] : (h.data ?? []).map(r => ({
          id: r.id, currency: r.currency, rate: num(r.rate), date: r.created_at, by: r.created_by ? who.get(r.created_by) || undefined : undefined,
        })) as CurrencySettings['history'],
      }
    },

    async saveCurrency(input) {
      const cur = await supabase.from('organizations').select('rate_usd,rate_eur').eq('id', orgId).single()
      fail(cur.error)
      const row: Record<string, unknown> = { default_currency: input.defaultCurrency, rate_usd: input.usd, rate_eur: input.eur }
      if (num(cur.data.rate_usd) !== num(input.usd) || num(cur.data.rate_eur) !== num(input.eur)) row.rates_updated_at = new Date().toISOString()
      const { data, error } = await supabase.from('organizations').update(row).eq('id', orgId).select('id')
      fail(error)
      if (!data?.length) throw new Error('NOT_ALLOWED')
    },

    async loadBusiness() {
      const { data, error } = await supabase.from('organizations')
        .select('name,phone,address,email,kkf,vat_number,bank_details,logo,invoice_footer,default_language,default_tax_rate,default_due_days').eq('id', orgId).single()
      fail(error)
      business = {
        name: data.name, phone: data.phone ?? '', address: data.address ?? '', footer: data.invoice_footer ?? '',
        language: data.default_language === 'en' ? 'en' : 'nl', taxRate: num(data.default_tax_rate),
        email: data.email ?? '', kkf: data.kkf ?? '', vatNumber: data.vat_number ?? '', bankDetails: data.bank_details ?? '',
        logo: data.logo ?? null, dueDays: num(data.default_due_days) || 30,
      }
      return business
    },

    async loadCustomers() {
      const full = await supabase.from('companies')
        .select('id,name,kind,address,phone,email,registration_no,tax_id,contacts(id,name,first_name,last_name,position,phone,email)')
        .eq('org_id', orgId).order('name')
      let rows = full.data as CompanyRow[] | null
      if (full.error) {
        // database not upgraded yet (Stage 2 migration): fall back to the original columns
        const basic = await supabase.from('companies').select('id,name,address,phone,email,contacts(id,name,position,phone,email)').eq('org_id', orgId).order('name')
        fail(basic.error)
        legacyCustomers = true
        rows = basic.data as CompanyRow[] | null
      } else legacyCustomers = false
      return (rows ?? []).map(toCustomer)
    },

    async saveCustomer(input, id) {
      const row: Record<string, unknown> = {
        name: input.name.trim(), address: input.address.trim() || null, phone: input.phone.trim() || null, email: input.email.trim() || null,
      }
      if (!legacyCustomers) Object.assign(row, { kind: input.kind, registration_no: input.registrationNo.trim() || null, tax_id: input.taxId.trim() || null })
      if (id) {
        const { error } = await supabase.from('companies').update(row).eq('id', id)
        fail(error)
        return id
      }
      const { data, error } = await supabase.from('companies').insert({ ...row, org_id: orgId }).select('id').single()
      fail(error)
      return (data as { id: string }).id
    },

    async saveContact(customerId, input, id) {
      const name = `${input.firstName.trim()} ${input.lastName.trim()}`.trim()
      const row: Record<string, unknown> = { position: input.position.trim() || null, phone: input.phone.trim() || null, email: input.email.trim() || null }
      if (legacyCustomers) row.name = name
      else Object.assign(row, { first_name: input.firstName.trim(), last_name: input.lastName.trim() || null })
      if (id) {
        const { error } = await supabase.from('contacts').update(row).eq('id', id)
        fail(error)
      } else {
        const { error } = await supabase.from('contacts').insert({ ...row, name, org_id: orgId, company_id: customerId })
        fail(error)
      }
    },

    async loadCustomerInvoices(customerId) {
      const { data, error } = await supabase.from('invoices')
        .select('id,number,kind,issue_date,due_date,currency,total,amount_paid,status')
        .eq('company_id', customerId).order('issue_date', { ascending: false }).limit(30)
      fail(error)
      return (data ?? []).map(r => ({
        id: r.id, number: r.number, kind: r.kind, date: r.issue_date, dueDate: r.due_date, currency: r.currency,
        total: num(r.total), paid: num(r.amount_paid), status: r.status,
      }))
    },

    async createSale(input) {
      const biz = business ?? await this.loadBusiness()
      const c = input.customer
      let companyId = c.companyId
      if (!companyId && c.name.trim() && c.saveAsNew) {
        const r = await supabase.from('companies').insert({ org_id: orgId, name: c.name.trim(), phone: c.phone.trim() || null, ...(legacyCustomers ? {} : { kind: 'person' }) }).select('id').single()
        fail(r.error)
        companyId = (r.data as { id: string }).id
      }
      const { data: id, error } = await supabase.rpc('create_invoice', { p: {
        org_id: orgId, kind: 'receipt', currency: 'SRD', language: biz.language, issue_date: localDay(),
        tax_rate: biz.taxRate, discount: input.discount, paid_method: input.method,
        company_id: companyId ?? null, contact_id: companyId ? c.contactId ?? null : null,
        client_name: c.name.trim() || null, client_phone: c.phone.trim() || null,
        items: input.lines.map(l => ({ product_id: l.productId, description: l.name, qty: l.qty, unit_price: l.unitPrice })),
      } })
      fail(error)
      const r = await supabase.from('invoices')
        .select('id,number,subtotal,discount,tax_rate,tax_amount,total,client_name,contact_phone,created_at').eq('id', id as string).single()
      fail(r.error)
      const inv = r.data
      return {
        id: inv.id, number: inv.number, date: inv.created_at, lines: input.lines,
        subtotal: num(inv.subtotal), discount: num(inv.discount), taxRate: num(inv.tax_rate), taxAmount: num(inv.tax_amount), total: num(inv.total),
        method: input.method, customerName: inv.client_name ?? '', phone: c.phone.trim() || inv.contact_phone || '',
      }
    },
  
    async loadInvoices() {
      const cols = 'id,number,company_id,client_name,contact_name,contact_phone,issue_date,due_date,currency,fx_rate,total,amount_paid,status,created_at'
      let r = await supabase.from('invoices').select(cols + ',sent_at').eq('org_id', orgId).eq('kind', 'invoice')
        .order('issue_date', { ascending: false }).order('created_at', { ascending: false }).limit(1000)
      if (r.error) r = await supabase.from('invoices').select(cols).eq('org_id', orgId).eq('kind', 'invoice')
        .order('issue_date', { ascending: false }).order('created_at', { ascending: false }).limit(1000) as typeof r
      fail(r.error)
      return (r.data ?? []).map(toInvoiceSummary)
    },

    async loadInvoice(id) {
      const cols = 'id,number,company_id,contact_id,client_name,client_address,contact_name,contact_phone,issue_date,due_date,currency,fx_rate,language,subtotal,discount,tax_rate,tax_amount,total,amount_paid,status,notes,void_reason,created_at'
      const items = 'invoice_items(product_id,description,qty,unit_price,line_total,position)'
      let r = await supabase.from('invoices')
        .select(`${cols},sent_at,${items},payments(id,amount,paid_at,method,note,currency,amount_original,pay_rate_srd,inv_rate_srd)`).eq('id', id).single()
      if (r.error) r = await supabase.from('invoices').select(`${cols},${items},payments(id,amount,paid_at,method,note)`).eq('id', id).single() as typeof r
      fail(r.error)
      const d = r.data as Record<string, any>
      const lines = ((d.invoice_items ?? []) as any[]).sort((a, b) => a.position - b.position).map(l => ({
        productId: l.product_id, description: l.description, qty: num(l.qty), unitPrice: num(l.unit_price), lineTotal: num(l.line_total),
      }))
      const payments: InvoicePayment[] = ((d.payments ?? []) as any[]).map(p => ({
        id: p.id, amount: num(p.amount), paidAt: p.paid_at, method: p.method ?? '', note: p.note ?? '',
        currency: p.currency ?? null, amountOriginal: p.amount_original == null ? null : num(p.amount_original),
        payRateSrd: p.pay_rate_srd == null ? null : num(p.pay_rate_srd), invRateSrd: p.inv_rate_srd == null ? null : num(p.inv_rate_srd),
      })).sort((a, b) => a.paidAt.localeCompare(b.paidAt))
      return {
        ...toInvoiceSummary(d), customerAddress: d.client_address ?? '', contactId: d.contact_id, language: d.language === 'en' ? 'en' : 'nl',
        subtotal: num(d.subtotal), discount: num(d.discount), taxRate: num(d.tax_rate), taxAmount: num(d.tax_amount),
        notes: d.notes ?? '', voidReason: d.void_reason ?? '', lines, payments,
      } as InvoiceDetail
    },

    async createInvoice(f) {
      const { data, error } = await supabase.rpc('create_invoice', { p: {
        org_id: orgId, kind: 'invoice', currency: f.currency, language: f.language, issue_date: f.issueDate, due_date: f.dueDate || null,
        tax_rate: f.taxRate, discount: f.discount, notes: f.notes.trim() || null,
        company_id: f.customerId, contact_id: f.contactId || null,
        items: f.lines.map(l => ({ product_id: l.productId, description: l.description, qty: l.qty, unit_price: l.unitPrice })),
      } })
      fail(error)
      return data as string
    },

    async loadDrafts() {
      const r = await supabase.from('invoice_drafts').select('id,data,updated_at').eq('org_id', orgId).order('updated_at', { ascending: false })
      if (r.error) { draftsInDb = false; return localDrafts.read() }
      draftsInDb = true
      return (r.data ?? []).map(d => ({ id: d.id, updatedAt: d.updated_at, form: d.data as InvoiceForm }))
    },

    async saveDraft(form, id) {
      if (!draftsInDb) return localDrafts.save(form, id)
      if (id) {
        const { error } = await supabase.from('invoice_drafts').update({ data: form, updated_at: new Date().toISOString() }).eq('id', id)
        fail(error)
        return id
      }
      const { data, error } = await supabase.from('invoice_drafts').insert({ org_id: orgId, data: form }).select('id').single()
      fail(error)
      return (data as { id: string }).id
    },

    async deleteDraft(id) {
      if (!draftsInDb) { localDrafts.remove(id); return }
      const { error } = await supabase.from('invoice_drafts').delete().eq('id', id)
      fail(error)
    },

    async addPayment(invoiceId, p) {
      const fx = await supabase.rpc('add_payment_fx', {
        p_invoice: invoiceId, p_currency: p.currency, p_amount_original: p.amount, p_pay_rate_srd: p.payRateSrd, p_inv_rate_srd: p.invRateSrd,
        p_method: p.method, p_note: p.note || null, p_paid_at: new Date(p.date + 'T12:00:00').toISOString(),
      })
      if (!fx.error) return
      if (!/add_payment_fx|PGRST202|Could not find the function/i.test(`${fx.error.message} ${fx.error.code ?? ''}`)) fail(fx.error)
      // database not upgraded yet: only same-currency payments are possible
      const inv = await supabase.from('invoices').select('currency').eq('id', invoiceId).single()
      fail(inv.error)
      if (inv.data.currency !== p.currency) throw new Error('FX_NOT_READY')
      const { error } = await supabase.rpc('add_payment', {
        p_invoice: invoiceId, p_amount: p.amount, p_method: p.method, p_note: p.note || null, p_paid_at: new Date(p.date + 'T12:00:00').toISOString(),
      })
      fail(error)
    },

    async voidInvoice(id, reason) {
      const { error } = await supabase.rpc('void_invoice', { p_id: id, p_reason: reason })
      fail(error)
    },

    async loadDashboard(from, to) {
      const today = localDay()
      const [inRange, open, exp, pays] = await Promise.all([
        supabase.from('invoices').select('total,fx_rate').eq('org_id', orgId).neq('status', 'void').gte('issue_date', from).lte('issue_date', to),
        supabase.from('invoices').select('total,amount_paid,fx_rate,due_date').eq('org_id', orgId).eq('kind', 'invoice').eq('status', 'unpaid'),
        supabase.from('expenses').select('amount,fx_rate,currency').eq('org_id', orgId).gte('expense_date', from).lte('expense_date', to),
        supabase.from('payments').select('id,amount,paid_at,invoices(number,client_name,currency)').eq('org_id', orgId).order('paid_at', { ascending: false }).limit(6),
      ])
      fail(inRange.error); fail(open.error); fail(pays.error)
      const srd = (amount: unknown, rate: unknown) => num(amount) * (num(rate) || 1)
      return {
        sales: (inRange.data ?? []).reduce((a, r) => a + srd(r.total, r.fx_rate), 0),
        salesCount: (inRange.data ?? []).length,
        expenses: exp.error ? 0 : (exp.data ?? []).reduce((a, r) => a + (r.currency === 'SRD' ? num(r.amount) : srd(r.amount, r.fx_rate)), 0),
        debt: (open.data ?? []).reduce((a, r) => a + srd(num(r.total) - num(r.amount_paid), r.fx_rate), 0),
        overdueCount: (open.data ?? []).filter(r => r.due_date && r.due_date < today).length,
        payments: (pays.data ?? []).map(p => {
          const inv = p.invoices as unknown as { number: string; client_name: string | null; currency: string } | null
          return { id: p.id, date: p.paid_at, number: inv?.number ?? '', customer: inv?.client_name ?? '', amount: num(p.amount), currency: inv?.currency ?? 'SRD' }
        }),
      }
    },

    async markSent(id) {
      await supabase.rpc('mark_invoice_sent', { p_id: id }) // ignored if the database isn't upgraded yet
    },
  }
}

function toInvoiceSummary(d: Record<string, any>): InvoiceSummary {
  return {
    id: d.id, number: d.number, customerId: d.company_id, customerName: d.client_name ?? '', contactName: d.contact_name ?? '',
    contactPhone: d.contact_phone ?? '', issueDate: d.issue_date, dueDate: d.due_date, currency: d.currency, fxRate: num(d.fx_rate) || 1,
    total: num(d.total), paid: num(d.amount_paid), status: d.status, sentAt: d.sent_at ?? null, createdAt: d.created_at,
  }
}
