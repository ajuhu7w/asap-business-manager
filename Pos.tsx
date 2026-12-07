import { useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { CheckCircle2, MessageCircle, Minus, Plus, Printer, Search, ShoppingCart, Trash2, UserRound, X } from 'lucide-react'
import type { Business, Customer, PayMethod, Product, SaleResult } from './types'
import { errorText, useStore, useToast } from './store'
import { Button, IconButton } from './Button'
import { Card, EmptyState } from './Card'
import { Field, Input, MoneyInput, Select } from './Field'
import { Modal } from './Modal'
import { ProductThumb } from './ProductThumb'
import { cn, formatNumber, formatSRD } from './format'
import { METHOD_LABELS, receiptText, whatsappLink, whatsappNumber } from './receipt'

interface CartLine { product: Product; qty: number }
interface CustomerState { companyId?: string; contactId?: string; name: string; phone: string; saveAsNew: boolean }
const NO_CUSTOMER: CustomerState = { name: '', phone: '', saveAsNew: true }
const METHODS: PayMethod[] = ['cash', 'card', 'bank', 'other']

const round2 = (n: number) => Math.round(n * 100) / 100
const maxQty = (p: Product) => (p.trackStock ? p.stock : Infinity)

export function PosPage() {
  const { products, categories, business, customers, completeSale } = useStore()
  const notify = useToast()
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('all')
  const [cart, setCart] = useState<CartLine[]>([])
  const [discount, setDiscount] = useState('')
  const [method, setMethod] = useState<PayMethod>('cash')
  const [received, setReceived] = useState('')
  const [customer, setCustomer] = useState<CustomerState>(NO_CUSTOMER)
  const [busy, setBusy] = useState(false)
  const [cartOpen, setCartOpen] = useState(false)
  const [done, setDone] = useState<{ sale: SaleResult; change: number } | null>(null)
  const searchRef = useRef<HTMLInputElement>(null)

  const sellable = products.filter(p => p.status === 'active')
  const usedCategories = categories.filter(c => sellable.some(p => p.category === c))
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase()
    return sellable
      .filter(p => category === 'all' || p.category === category)
      .filter(p => !q || [p.name, p.sku, p.description].some(v => v.toLowerCase().includes(q)))
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [sellable, search, category])

  const inCart = (id: string) => cart.find(l => l.product.id === id)?.qty ?? 0

  const add = (p: Product) => {
    if (inCart(p.id) + 1 > maxQty(p)) { notify(p.stock <= 0 ? `${p.name} is out of stock.` : `Only ${formatNumber(p.stock)} of ${p.name} in stock.`, 'error'); return }
    setCart(c => (c.some(l => l.product.id === p.id) ? c.map(l => (l.product.id === p.id ? { ...l, qty: l.qty + 1 } : l)) : [...c, { product: p, qty: 1 }]))
  }
  const setQty = (id: string, qty: number) => {
    setCart(c => c.flatMap(l => {
      if (l.product.id !== id) return [l]
      if (qty <= 0) return []
      if (qty > maxQty(l.product)) { notify(`Only ${formatNumber(l.product.stock)} of ${l.product.name} in stock.`, 'error'); return [l] }
      return [{ ...l, qty }]
    }))
  }

  const subtotal = round2(cart.reduce((s, l) => s + round2(l.qty * l.product.sellingPrice), 0))
  const disc = Math.min(Math.max(Number(discount) || 0, 0), subtotal)
  const taxRate = business?.taxRate ?? 0
  const tax = round2((subtotal - disc) * taxRate / 100)
  const total = round2(subtotal - disc + tax)
  const receivedNum = Number(received) || 0
  const change = method === 'cash' && receivedNum > 0 ? round2(receivedNum - total) : 0
  const itemCount = cart.reduce((s, l) => s + l.qty, 0)

  const onSearchKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return
    const q = search.trim().toLowerCase()
    if (!q) return
    const exact = sellable.find(p => p.sku && p.sku.toLowerCase() === q)
    const pick = exact ?? (shown.length === 1 ? shown[0] : null)
    if (pick) { add(pick); setSearch('') }
  }

  const reset = () => {
    setCart([]); setDiscount(''); setReceived(''); setMethod('cash'); setCustomer(NO_CUSTOMER)
  }

  const charge = async () => {
    if (!cart.length || busy) return
    if (method === 'cash' && received !== '' && receivedNum < total) { notify('Amount received is less than the total.', 'error'); return }
    setBusy(true)
    try {
      // don't create a duplicate customer: reuse one with exactly the same name
      const same = !customer.companyId && customer.name.trim()
        ? customers.find(c => c.name.trim().toLowerCase() === customer.name.trim().toLowerCase()) : undefined
      const sale = await completeSale({
        lines: cart.map(l => ({ productId: l.product.id, name: l.product.name, qty: l.qty, unitPrice: l.product.sellingPrice })),
        discount: disc, method,
        customer: { ...customer, companyId: customer.companyId ?? same?.id, name: customer.name.trim(), phone: customer.phone.trim(), saveAsNew: customer.saveAsNew && !same },
      })
      setDone({ sale, change: Math.max(change, 0) })
      setCartOpen(false)
      reset()
    } catch (err) {
      notify(errorText(err), 'error')
    } finally {
      setBusy(false)
    }
  }

  const panel = (inDrawer?: boolean) => (
    <CartPanel inDrawer={inDrawer}
      cart={cart} setQty={setQty} clear={() => setCart([])}
      subtotal={subtotal} discount={discount} setDiscount={setDiscount} disc={disc} taxRate={taxRate} tax={tax} total={total}
      method={method} setMethod={setMethod} received={received} setReceived={setReceived} change={change}
      customers={customers} customer={customer} setCustomer={setCustomer}
      busy={busy} onCharge={charge}
    />
  )

  return (
    <div className="pb-24 lg:pb-0">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <section aria-label="Products" className="min-w-0">
          <div className="relative">
            <Search size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" aria-hidden />
            <input ref={searchRef} id="pos-search" value={search} onChange={e => setSearch(e.target.value)} onKeyDown={onSearchKey}
              placeholder="Search name or scan barcode / SKU" autoComplete="off" aria-label="Search products"
              className="h-11 w-full rounded-lg border border-line bg-white pl-10 pr-10 text-[15px] focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15" />
            {search && <IconButton label="Clear search" className="absolute right-1 top-1" onClick={() => { setSearch(''); searchRef.current?.focus() }}><X size={16} /></IconButton>}
          </div>

          <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0" role="tablist" aria-label="Categories">
            {['all', ...usedCategories].map(c => (
              <button key={c} type="button" role="tab" aria-selected={category === c} onClick={() => setCategory(c)}
                className={cn('h-9 shrink-0 whitespace-nowrap rounded-full border px-3.5 text-sm font-medium',
                  category === c ? 'border-brand bg-brand-soft text-brand' : 'border-line bg-white text-ink hover:bg-canvas')}>
                {c === 'all' ? 'All' : c}
              </button>
            ))}
          </div>

          {shown.length === 0 ? (
            <Card className="mt-4"><EmptyState icon={<Search size={22} />} title="No products found" description="Try another name or category." /></Card>
          ) : (
            <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
              {shown.map(p => {
                const out = p.trackStock && p.stock - inCart(p.id) <= 0
                const qty = inCart(p.id)
                return (
                  <li key={p.id}>
                    <button type="button" onClick={() => add(p)} disabled={out} aria-label={`Add ${p.name}`}
                      className={cn('relative flex h-full w-full flex-col rounded-lg border bg-white p-3 text-left transition-colors',
                        qty ? 'border-brand' : 'border-line hover:border-ink/25', out && 'cursor-not-allowed opacity-50')}>
                      {qty > 0 && <span className="absolute right-2 top-2 rounded-full bg-brand px-2 py-0.5 text-xs font-semibold text-white">{qty}</span>}
                      <ProductThumb product={p} size={44} />
                      <span className="mt-2 line-clamp-2 text-sm font-medium leading-snug">{p.name}</span>
                      {p.description && <span className="mt-0.5 line-clamp-2 text-xs text-ink-muted">{p.description}</span>}
                      <span className="mt-auto pt-2 text-[15px] font-semibold">{formatSRD(p.sellingPrice)}</span>
                      <span className={cn('text-xs', p.trackStock && p.stock <= p.minStock ? 'text-brand' : 'text-ink-muted')}>
                        {!p.trackStock ? 'Service' : p.stock <= 0 ? 'Out of stock' : `${formatNumber(p.stock)} in stock`}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <aside className="hidden lg:block" aria-label="Current sale">
          <div className="sticky top-24">{panel()}</div>
        </aside>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white px-4 py-3 lg:hidden">
        <div className="mx-auto flex max-w-3xl items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs text-ink-muted">{itemCount} {itemCount === 1 ? 'item' : 'items'}</p>
            <p className="text-base font-semibold">{formatSRD(total)}</p>
          </div>
          <Button variant="primary" icon={<ShoppingCart size={17} />} onClick={() => setCartOpen(true)} disabled={!cart.length}>View sale</Button>
        </div>
      </div>

      <Modal open={cartOpen} title="Current sale" variant="drawer" onClose={() => setCartOpen(false)}>
        {panel(true)}
      </Modal>

      {done && business && <SaleDone sale={done.sale} change={done.change} business={business} onClose={() => { setDone(null); searchRef.current?.focus() }} />}
    </div>
  )
}

/* ---------- cart + checkout ---------- */
interface CartPanelProps {
  cart: CartLine[]; setQty: (id: string, qty: number) => void; clear: () => void
  subtotal: number; discount: string; setDiscount: (v: string) => void; disc: number; taxRate: number; tax: number; total: number
  method: PayMethod; setMethod: (m: PayMethod) => void; received: string; setReceived: (v: string) => void; change: number
  customers: Customer[]; customer: CustomerState; setCustomer: (c: CustomerState) => void
  busy: boolean; onCharge: () => void
  inDrawer?: boolean
}

function CartPanel(p: CartPanelProps) {
  const [showDiscount, setShowDiscount] = useState(false)
  if (!p.cart.length) {
    return (
      <Card>
        <EmptyState icon={<ShoppingCart size={22} />} title="No items yet" description="Tap a product to add it to this sale." />
      </Card>
    )
  }
  return (
    <Shell inDrawer={p.inDrawer}>
      <div className={cn('flex items-center justify-between border-b border-line', p.inDrawer ? 'px-4 pb-2' : 'px-4 py-3')}>
        {p.inDrawer ? <span className="text-sm text-ink-muted">{p.cart.reduce((n, l) => n + l.qty, 0)} items</span> : <h2 className="font-semibold">Current sale</h2>}
        <Button size="sm" variant="ghost" icon={<Trash2 size={15} />} onClick={p.clear}>Clear</Button>
      </div>

      <ul className="max-h-[38vh] divide-y divide-line overflow-y-auto">
        {p.cart.map(l => (
          <li key={l.product.id} className="px-4 py-2.5">
            <div className="flex items-start justify-between gap-3">
              <p className="min-w-0 text-sm font-medium leading-snug">{l.product.name}</p>
              <span className="shrink-0 text-sm font-semibold tabular-nums">{formatSRD(round2(l.qty * l.product.sellingPrice))}</span>
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-3">
              <p className="text-xs text-ink-muted">{formatSRD(l.product.sellingPrice)} each</p>
              <div className="flex items-center rounded-lg border border-line">
                <IconButton label={`One less ${l.product.name}`} className="h-8 w-8" onClick={() => p.setQty(l.product.id, l.qty - 1)}><Minus size={15} /></IconButton>
                <span className="w-7 text-center text-sm font-semibold tabular-nums">{l.qty}</span>
                <IconButton label={`One more ${l.product.name}`} className="h-8 w-8" onClick={() => p.setQty(l.product.id, l.qty + 1)}><Plus size={15} /></IconButton>
              </div>
            </div>
          </li>
        ))}
      </ul>

      <div className="space-y-1.5 border-t border-line px-4 py-3 text-sm">
        <Row label="Subtotal" value={formatSRD(p.subtotal)} />
        {showDiscount || p.discount ? (
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="pos-discount" className="text-ink-muted">Discount</label>
            <MoneyInput id="pos-discount" className="h-9 w-40" value={p.discount} onChange={e => p.setDiscount(e.target.value)} placeholder="0.00" />
          </div>
        ) : (
          <button type="button" className="text-sm font-medium text-brand hover:underline" onClick={() => setShowDiscount(true)}>Add discount</button>
        )}
        {p.taxRate > 0 && <Row label={`VAT ${p.taxRate}%`} value={formatSRD(p.tax)} />}
        <div className="flex items-center justify-between pt-1 text-base font-semibold">
          <span>Total</span><span className="tabular-nums">{formatSRD(p.total)}</span>
        </div>
      </div>

      <div className="space-y-4 border-t border-line px-4 py-4">
        <CustomerPicker customers={p.customers} value={p.customer} onChange={p.setCustomer} />

        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">Payment</legend>
          <div className="grid grid-cols-4 gap-1.5">
            {METHODS.map(m => (
              <button key={m} type="button" onClick={() => p.setMethod(m)} aria-pressed={p.method === m}
                className={cn('h-9 rounded-lg border text-xs font-medium sm:text-sm',
                  p.method === m ? 'border-brand bg-brand-soft text-brand' : 'border-line bg-white hover:bg-canvas')}>
                {m === 'bank' ? 'Bank' : METHOD_LABELS[m]}
              </button>
            ))}
          </div>
        </fieldset>

        {p.method === 'cash' && (
          <div className="grid grid-cols-2 items-end gap-3">
            <Field label="Cash received" htmlFor="pos-received">
              <MoneyInput id="pos-received" value={p.received} onChange={e => p.setReceived(e.target.value)} placeholder={p.total.toFixed(2)} />
            </Field>
            <div className="pb-2 text-right">
              <p className="text-xs text-ink-muted">Change</p>
              <p className={cn('text-base font-semibold tabular-nums', p.change < 0 && 'text-brand')}>{p.received ? formatSRD(p.change) : '—'}</p>
            </div>
          </div>
        )}

        <Button variant="primary" className="h-12 w-full text-base" disabled={p.busy} onClick={p.onCharge}>
          {p.busy ? 'Saving…' : `Charge ${formatSRD(p.total)}`}
        </Button>
      </div>
    </Shell>
  )
}

const Shell = ({ inDrawer, children }: { inDrawer?: boolean; children: React.ReactNode }) =>
  inDrawer ? <div className="-mx-5 -mt-3 flex flex-col">{children}</div> : <Card className="flex flex-col">{children}</Card>

const Row = ({ label, value }: { label: string; value: string }) => (
  <div className="flex items-center justify-between"><span className="text-ink-muted">{label}</span><span className="tabular-nums">{value}</span></div>
)

/* ---------- customer ---------- */
function CustomerPicker({ customers, value, onChange }: { customers: Customer[]; value: CustomerState; onChange: (c: CustomerState) => void }) {
  const [focused, setFocused] = useState(false)
  const selected = value.companyId ? customers.find(c => c.id === value.companyId) : undefined
  const q = value.name.trim().toLowerCase()
  const qd = q.replace(/\D/g, '')
  const matches = !selected && q ? customers.filter(c => c.name.toLowerCase().includes(q) || c.contacts.some(k => k.name.toLowerCase().includes(q))
    || (qd.length >= 3 && [c.phone, ...c.contacts.map(k => k.phone)].some(ph => ph.replace(/\D/g, '').includes(qd)))).slice(0, 5) : []

  const pick = (c: Customer) => {
    const contact = c.contacts.find(k => k.phone) ?? c.contacts[0]
    onChange({ companyId: c.id, contactId: contact?.id, name: c.name, phone: contact?.phone || c.phone, saveAsNew: false })
  }

  return (
    <div className="space-y-3">
      <Field label="Customer (optional)" htmlFor="pos-customer">
        {selected ? (
          <div className="flex h-10 items-center gap-2 rounded-lg border border-line bg-canvas px-3">
            <UserRound size={16} className="text-ink-muted" aria-hidden />
            <span className="min-w-0 flex-1 truncate text-sm font-medium">{selected.name}</span>
            <IconButton label="Remove customer" className="-mr-2 h-8 w-8" onClick={() => onChange(NO_CUSTOMER)}><X size={15} /></IconButton>
          </div>
        ) : (
          <div className="relative">
            <Input id="pos-customer" value={value.name} placeholder="Walk-in, or type a name or phone" autoComplete="off"
              onFocus={() => setFocused(true)} onBlur={() => setTimeout(() => setFocused(false), 150)}
              onChange={e => onChange({ ...value, name: e.target.value })} />
            {focused && matches.length > 0 && (
              <ul className="absolute inset-x-0 top-11 z-10 overflow-hidden rounded-lg border border-line bg-white shadow-sm">
                {matches.map(c => (
                  <li key={c.id}>
                    <button type="button" onMouseDown={e => e.preventDefault()} onClick={() => pick(c)} className="flex w-full flex-col px-3 py-2 text-left hover:bg-canvas">
                      <span className="text-sm font-medium">{c.name}</span>
                      {(c.contacts[0]?.name || c.phone) && <span className="text-xs text-ink-muted">{[c.contacts[0]?.name, c.contacts.find(k => k.phone)?.phone || c.phone].filter(Boolean).join(' · ')}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </Field>

      {selected && selected.contacts.length > 1 && (
        <Field label="Contact person" htmlFor="pos-contact">
          <Select id="pos-contact" value={value.contactId ?? ''} onChange={e => {
            const k = selected.contacts.find(x => x.id === e.target.value)
            onChange({ ...value, contactId: k?.id, phone: k?.phone || selected.phone })
          }}>
            {selected.contacts.map(k => <option key={k.id} value={k.id}>{k.name}{k.phone ? ` · ${k.phone}` : ''}</option>)}
          </Select>
        </Field>
      )}

      <Field label="WhatsApp number for receipt" htmlFor="pos-phone" hint="Leave empty if the customer doesn't want a receipt.">
        <Input id="pos-phone" type="tel" inputMode="tel" value={value.phone} placeholder="e.g. 8123456" onChange={e => onChange({ ...value, phone: e.target.value })} />
      </Field>

      {!selected && value.name.trim() && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="h-4 w-4 accent-brand" checked={value.saveAsNew} onChange={e => onChange({ ...value, saveAsNew: e.target.checked })} />
          Save as a new customer
        </label>
      )}
    </div>
  )
}

/* ---------- after the sale ---------- */
function SaleDone({ sale, change, business, onClose }: { sale: SaleResult; change: number; business: Business; onClose: () => void }) {
  const [phone, setPhone] = useState(sale.phone)
  const number = whatsappNumber(phone)
  const text = receiptText(sale, business)

  return (
    <>
      <Modal open title="Sale complete" onClose={onClose}
        footer={<>
          <Button icon={<Printer size={16} />} onClick={() => window.print()}>Print</Button>
          <Button variant="primary" onClick={onClose}>New sale</Button>
        </>}>
        <div className="text-center">
          <CheckCircle2 size={40} className="mx-auto text-emerald-600" aria-hidden />
          <p className="mt-2 text-sm text-ink-muted">Receipt {sale.number}</p>
          <p className="text-2xl font-semibold tabular-nums">{formatSRD(sale.total)}</p>
          <p className="text-sm text-ink-muted">Paid · {METHOD_LABELS[sale.method]}</p>
          {change > 0 && <p className="mt-3 rounded-lg bg-canvas px-3 py-2 text-base font-semibold">Give change: {formatSRD(change)}</p>}
        </div>

        <div className="mt-5 space-y-3 border-t border-line pt-5">
          <Field label="Send receipt on WhatsApp" htmlFor="done-phone" error={phone && !number ? 'Enter a valid number, e.g. 8123456 or +597 8123456.' : undefined}>
            <Input id="done-phone" type="tel" inputMode="tel" value={phone} placeholder="e.g. 8123456" onChange={e => setPhone(e.target.value)} invalid={!!phone && !number} />
          </Field>
          <a href={number ? whatsappLink(number, text) : undefined} target="_blank" rel="noreferrer" aria-disabled={!number}
            className={cn('flex h-11 w-full items-center justify-center gap-2 rounded-lg text-sm font-semibold text-white',
              number ? 'bg-[#1FA855] hover:bg-[#178a45]' : 'pointer-events-none bg-[#1FA855]/40')}>
            <MessageCircle size={18} /> Send receipt on WhatsApp
          </a>
          <p className="text-xs text-ink-muted">WhatsApp opens with this customer's chat and the receipt already typed. Just tap Send.</p>
        </div>
      </Modal>
      {createPortal(<PrintReceipt sale={sale} business={business} change={change} />, document.body)}
    </>
  )
}

function PrintReceipt({ sale, business, change }: { sale: SaleResult; business: Business; change: number }) {
  return (
    <div id="print-receipt" className="hidden" aria-hidden>
      <p style={{ fontWeight: 700, fontSize: 16, textAlign: 'center' }}>{business.name}</p>
      <p style={{ textAlign: 'center' }}>{[business.address, business.phone].filter(Boolean).join(' · ')}</p>
      <hr />
      <p>{business.language === 'nl' ? 'Bon' : 'Receipt'} {sale.number}<br />{new Date(sale.date).toLocaleString(business.language === 'nl' ? 'nl-NL' : 'en-GB')}</p>
      {sale.customerName && !/^(losse klant|walk-in customer)$/i.test(sale.customerName) && <p>{sale.customerName}</p>}
      <hr />
      {sale.lines.map((l, i) => (
        <div key={i}><div>{l.qty} x {l.name}</div><div style={{ textAlign: 'right' }}>{formatSRD(l.qty * l.unitPrice)}</div></div>
      ))}
      <hr />
      {sale.discount > 0 && <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Discount</span><span>-{formatSRD(sale.discount)}</span></div>}
      {sale.taxAmount > 0 && <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>VAT {sale.taxRate}%</span><span>{formatSRD(sale.taxAmount)}</span></div>}
      <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}><span>Total</span><span>{formatSRD(sale.total)}</span></div>
      <div>Paid: {METHOD_LABELS[sale.method]}</div>
      {change > 0 && <div>Change: {formatSRD(change)}</div>}
      <hr />
      <p style={{ textAlign: 'center' }}>{business.footer || (business.language === 'nl' ? 'Bedankt voor uw aankoop!' : 'Thank you for your purchase!')}</p>
    </div>
  )
}
