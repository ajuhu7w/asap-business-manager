import { supabase } from './supabase'
import type { Business, Customer, Product, ProductInput, Transaction } from './types'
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
  invoice_id: string | null
  invoices: { number: string; client_name: string | null } | null
  purchases: { supplier_name: string } | null
  products: { name: string; cost_srd: number | string | null } | null
}

const num = (v: unknown) => Number(v ?? 0) || 0

const toProduct = (r: ProductRow): Product => ({
  id: r.id,
  name: r.name,
  sku: r.sku ?? '',
  category: r.category ?? '',
  description: r.description ?? '',
  image: r.image_url,
  costPrice: num(r.cost_srd),
  sellingPrice: num(r.price_srd),
  stock: num(r.stock_qty),
  minStock: num(r.low_stock_at),
  trackStock: r.track_stock,
  supplierName: r.supplier_name ?? '',
  supplierUrl: r.supplier_url ?? '',
  status: r.active ? 'active' : 'archived',
  createdAt: r.created_at,
})

const MOVEMENT_SELECT =
  'id,product_id,change,reason,note,created_at,invoice_id,invoices(number,client_name),purchases(supplier_name),products(name,cost_srd)'

function fail(error: { message: string } | null): asserts error is null {
  if (error) throw new Error(error.message)
}

async function dataUrlToBlob(dataUrl: string) {
  return (await fetch(dataUrl)).blob()
}

export function createSupabaseRepo(orgId: string): Repo {
  let business: Business | null = null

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
    return rows.map(r => {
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
    })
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
  
    async loadBusiness() {
      const { data, error } = await supabase.from('organizations')
        .select('name,phone,address,invoice_footer,default_language,default_tax_rate').eq('id', orgId).single()
      fail(error)
      business = {
        name: data.name, phone: data.phone ?? '', address: data.address ?? '', footer: data.invoice_footer ?? '',
        language: data.default_language === 'en' ? 'en' : 'nl', taxRate: num(data.default_tax_rate),
      }
      return business
    },

    async loadCustomers() {
      const { data, error } = await supabase.from('companies')
        .select('id,name,phone,contacts(id,name,phone)').eq('org_id', orgId).order('name')
      fail(error)
      return (data ?? []).map(c => ({
        id: c.id, name: c.name, phone: c.phone ?? '',
        contacts: ((c.contacts ?? []) as { id: string; name: string; phone: string | null }[]).map(k => ({ id: k.id, name: k.name, phone: k.phone ?? '' })),
      })) as Customer[]
    },

    async createSale(input) {
      const biz = business ?? await this.loadBusiness()
      const c = input.customer
      let companyId = c.companyId
      if (!companyId && c.name.trim() && c.saveAsNew) {
        const r = await supabase.from('companies').insert({ org_id: orgId, name: c.name.trim(), phone: c.phone.trim() || null }).select('id').single()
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
  }
}
