import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, Check, PackagePlus, Plus, Search, Trash2, UserPlus } from 'lucide-react'
import type { Currency, InvoiceForm, InvoiceLine, Product } from './types'
import { errorText, useNav, useStore, useToast } from './store'
import { Button, IconButton } from './Button'
import { Card } from './Card'
import { Field, Input, MoneyInput, Select, Textarea } from './Field'
import { Modal } from './Modal'
import { ProductThumb } from './ProductThumb'
import { cn, formatNumber } from './format'
import { addDaysIso, formatMoney, productPrice, rateSrd, round2, todayIso } from './money'
import { CustomerForm } from './Customers'

type Line = InvoiceLine & { key: string }
const key = () => Math.random().toString(36).slice(2, 9)

export function InvoiceFormPage() {
  const { editingId, go } = useNav()
  const { business, currency, customers, products, loadDrafts, loadInvoice, saveDraft, deleteDraft, createInvoice } = useStore()
  const notify = useToast()
  const [form, setForm] = useState<InvoiceForm | null>(null)
  const [lines, setLines] = useState<Line[]>([])
  const [draftId, setDraftId] = useState<string | undefined>()
  const [savedAt, setSavedAt] = useState<string | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [picking, setPicking] = useState(false)
  const [newCustomer, setNewCustomer] = useState(false)
  const touched = useRef(false)

  // load: blank, a saved draft, or a copy of an existing invoice
  useEffect(() => {
    if (!business) return
    const today = todayIso()
    const blank: InvoiceForm = {
      customerId: '', contactId: '', issueDate: today, dueDate: addDaysIso(today, business.dueDays), currency: currency?.defaultCurrency ?? 'SRD',
      language: business.language, lines: [], discount: 0, taxRate: business.taxRate, notes: '',
    }
    let cancelled = false
    const apply = (f: InvoiceForm, id?: string) => {
      if (cancelled) return
      setForm(f); setLines(f.lines.map(l => ({ ...l, key: key() }))); setDraftId(id)
    }
    if (editingId?.startsWith('dup:')) {
      loadInvoice(editingId.slice(4)).then(inv => apply({
        ...blank, customerId: inv.customerId ?? '', contactId: inv.contactId ?? '', currency: inv.currency, language: inv.language,
        discount: inv.discount, taxRate: inv.taxRate, notes: inv.notes,
        lines: inv.lines.map(l => ({ productId: l.productId, description: l.description, qty: l.qty, unitPrice: l.unitPrice })),
      })).catch(e => { notify(errorText(e), 'error'); apply(blank) })
    } else if (editingId) {
      loadDrafts().then(ds => {
        const d = ds.find(x => x.id === editingId)
        if (d) { apply({ ...blank, ...d.form }, d.id); setSavedAt(d.updatedAt) } else apply(blank)
      }).catch(() => apply(blank))
    } else apply(blank)
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingId, business])

  const full: InvoiceForm | null = form && { ...form, lines: lines.map(({ key: _k, ...l }) => l) }

  // autosave as a draft so nothing is lost when leaving or refreshing
  useEffect(() => {
    if (!full || !touched.current) return
    if (!full.customerId && full.lines.length === 0) return
    const t = window.setTimeout(async () => {
      try {
        const id = await saveDraft(full, draftId)
        if (!draftId) {
          setDraftId(id)
          try { window.history.replaceState(null, '', `#invoice-new=${encodeURIComponent(id)}`) } catch { /* ignore */ }
        }
        setSavedAt(new Date().toISOString())
      } catch { /* keep working; the next change tries again */ }
    }, 1000)
    return () => window.clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(full)])

  const customer = customers.find(c => c.id === form?.customerId)
  const sortedCustomers = useMemo(() => [...customers].sort((a, b) => a.name.localeCompare(b.name)), [customers])

  if (!form || !business) return <p className="py-10 text-sm text-ink-muted">Loading…</p>
  const cur = form.currency

  const update = (patch: Partial<InvoiceForm>) => { touched.current = true; setForm({ ...form, ...patch }); setErrors({}) }
  const setLine = (k: string, patch: Partial<InvoiceLine>) => { touched.current = true; setLines(ls => ls.map(l => (l.key === k ? { ...l, ...patch } : l))); setErrors({}) }
  const addProduct = (p: Product) => {
    touched.current = true
    setLines(ls => {
      const same = ls.find(l => l.productId === p.id)
      if (same) return ls.map(l => (l === same ? { ...l, qty: l.qty + 1 } : l))
      return [...ls, { key: key(), productId: p.id, description: p.name, qty: 1, unitPrice: productPrice(p, cur, currency) }]
    })
  }
  const changeCurrency = (next: Currency) => {
    const from = rateSrd(cur, currency); const to = rateSrd(next, currency)
    touched.current = true
    setLines(ls => ls.map(l => {
      const p = l.productId ? products.find(x => x.id === l.productId) : undefined
      if (p) return { ...l, unitPrice: productPrice(p, next, currency) }
      return from && to ? { ...l, unitPrice: round2(l.unitPrice * from / to) } : l
    }))
    setForm({ ...form, currency: next })
  }

  const subtotal = round2(lines.reduce((s, l) => s + round2((l.qty || 0) * (l.unitPrice || 0)), 0))
  const disc = Math.min(Math.max(form.discount || 0, 0), subtotal)
  const tax = round2((subtotal - disc) * (form.taxRate || 0) / 100)
  const total = round2(subtotal - disc + tax)
  const missingRate = cur !== 'SRD' && !rateSrd(cur, currency)

  const submit = async () => {
    if (busy || !full) return
    const errs: Record<string, string> = {}
    if (!form.customerId) errs.customer = 'Choose a customer.'
    if (lines.length === 0) errs.lines = 'Add at least one product or line.'
    lines.forEach(l => {
      if (!l.description.trim()) errs[`d-${l.key}`] = 'Describe this line.'
      if (!(l.qty > 0)) errs[`q-${l.key}`] = 'Quantity above 0.'
      if (!(l.unitPrice >= 0)) errs[`p-${l.key}`] = 'Price 0 or more.'
      const p = l.productId ? products.find(x => x.id === l.productId) : undefined
      if (p?.trackStock && l.qty > p.stock) errs[`q-${l.key}`] = `Only ${formatNumber(p.stock)} in stock.`
    })
    if (form.dueDate && form.dueDate < form.issueDate) errs.dueDate = 'Due date is before the invoice date.'
    if (missingRate) errs.currency = `Set the ${cur} exchange rate in Settings first.`
    setErrors(errs)
    if (Object.keys(errs).length) { notify('Please check the highlighted fields.', 'error'); return }
    setBusy(true)
    try {
      const id = await createInvoice({ ...full, lines: full.lines.map(l => ({ ...l, description: l.description.trim() })) })
      if (draftId) await deleteDraft(draftId).catch(() => undefined)
      notify('Invoice created')
      go('invoice-view', { editingId: id })
    } catch (e) { notify(errorText(e), 'error') } finally { setBusy(false) }
  }

  const saveNow = async () => {
    if (!full) return
    try {
      const id = await saveDraft(full, draftId); setDraftId(id); setSavedAt(new Date().toISOString())
      notify('Draft saved'); go('invoices')
    } catch (e) { notify(errorText(e), 'error') }
  }

  return (
    <div className="mx-auto max-w-4xl pb-24">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" icon={<ArrowLeft size={16} />} onClick={() => go('invoices')}>Invoices</Button>
        <p className="text-sm text-ink-muted" aria-live="polite">{savedAt ? <span className="inline-flex items-center gap-1"><Check size={14} /> Draft saved</span> : 'Not saved yet'}</p>
      </div>
      <h1 className="mb-5 text-2xl font-semibold">{editingId?.startsWith('dup:') ? 'New invoice (copy)' : 'New invoice'}</h1>

      <div className="space-y-5">
        <Card className="p-5">
          <h2 className="mb-4 font-semibold">Customer</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Company or customer" htmlFor="if-customer" error={errors.customer}>
              <div className="flex gap-2">
                <Select id="if-customer" className="min-w-0 flex-1" value={form.customerId} onChange={e => {
                  const c = customers.find(x => x.id === e.target.value)
                  update({ customerId: e.target.value, contactId: c?.contacts.find(k => k.phone)?.id ?? c?.contacts[0]?.id ?? '' })
                }}>
                  <option value="">Choose…</option>
                  <optgroup label="Companies">{sortedCustomers.filter(c => c.kind === 'company').map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>
                  <optgroup label="Individuals">{sortedCustomers.filter(c => c.kind === 'person').map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>
                </Select>
                <IconButton label="New customer" className="h-10 w-10 border border-line" onClick={() => setNewCustomer(true)}><UserPlus size={17} /></IconButton>
              </div>
            </Field>
            {customer?.kind === 'company' && (
              <Field label="Contact person" htmlFor="if-contact" hint={customer.contacts.length === 0 ? 'This company has no contact persons yet.' : undefined}>
                <Select id="if-contact" value={form.contactId} onChange={e => update({ contactId: e.target.value })} disabled={customer.contacts.length === 0}>
                  <option value="">None</option>
                  {customer.contacts.map(k => <option key={k.id} value={k.id}>{k.name}{k.position ? ` – ${k.position}` : ''}</option>)}
                </Select>
              </Field>
            )}
          </div>
          {customer && (customer.address || customer.phone || customer.email) && (
            <p className="mt-3 text-sm text-ink-muted">{[customer.address, customer.phone, customer.email].filter(Boolean).join(' · ')}</p>
          )}
        </Card>

        <Card className="p-5">
          <h2 className="mb-4 font-semibold">Details</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Invoice date" htmlFor="if-date"><Input id="if-date" type="date" value={form.issueDate} onChange={e => update({ issueDate: e.target.value })} /></Field>
            <Field label="Due date" htmlFor="if-due" error={errors.dueDate}><Input id="if-due" type="date" value={form.dueDate} onChange={e => update({ dueDate: e.target.value })} invalid={!!errors.dueDate} /></Field>
            <Field label="Currency" htmlFor="if-cur" error={errors.currency}
              hint={cur !== 'SRD' && rateSrd(cur, currency) ? `Rate saved on the invoice: 1 ${cur} = SRD ${rateSrd(cur, currency)}` : undefined}>
              <Select id="if-cur" value={cur} onChange={e => changeCurrency(e.target.value as Currency)}>
                <option>SRD</option><option>USD</option><option>EUR</option>
              </Select>
            </Field>
            <Field label="Language" htmlFor="if-lang">
              <Select id="if-lang" value={form.language} onChange={e => update({ language: e.target.value as 'nl' | 'en' })}>
                <option value="nl">Nederlands</option><option value="en">English</option>
              </Select>
            </Field>
          </div>
        </Card>

        <Card>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-4">
            <h2 className="font-semibold">Items</h2>
            <div className="flex gap-2">
              <Button size="sm" icon={<Plus size={15} />} onClick={() => { touched.current = true; setLines(ls => [...ls, { key: key(), productId: null, description: '', qty: 1, unitPrice: 0 }]) }}>Custom line</Button>
              <Button size="sm" variant="primary" icon={<PackagePlus size={15} />} onClick={() => setPicking(true)}>Add product</Button>
            </div>
          </div>
          {errors.lines && <p className="px-5 pt-3 text-sm text-brand">{errors.lines}</p>}
          {lines.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-ink-muted">No items yet. Add a product from your inventory, or a custom line for services.</p>
          ) : (
            <ul className="divide-y divide-line">
              {lines.map(l => {
                const p = l.productId ? products.find(x => x.id === l.productId) : undefined
                return (
                  <li key={l.key} className="grid grid-cols-[1fr_auto] gap-3 px-5 py-4 md:grid-cols-[1fr_90px_150px_120px_auto] md:items-start">
                    <div className="col-span-2 md:col-span-1">
                      <label className="sr-only" htmlFor={`d-${l.key}`}>Description</label>
                      <Input id={`d-${l.key}`} value={l.description} onChange={e => setLine(l.key, { description: e.target.value })} placeholder="Description" invalid={!!errors[`d-${l.key}`]} />
                      {p && <p className="mt-1 text-xs text-ink-muted">{p.sku}{p.trackStock ? ` · ${formatNumber(p.stock)} in stock` : ''}{p.description ? ` · ${p.description}` : ''}</p>}
                      {errors[`d-${l.key}`] && <p className="mt-1 text-xs text-brand">{errors[`d-${l.key}`]}</p>}
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-ink-muted md:sr-only" htmlFor={`q-${l.key}`}>Qty</label>
                      <Input id={`q-${l.key}`} type="number" inputMode="decimal" min="0" step="any" value={Number.isFinite(l.qty) ? l.qty : ''}
                        onChange={e => setLine(l.key, { qty: e.target.value === '' ? NaN : Number(e.target.value) })} invalid={!!errors[`q-${l.key}`]} />
                      {errors[`q-${l.key}`] && <p className="mt-1 text-xs text-brand">{errors[`q-${l.key}`]}</p>}
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-ink-muted md:sr-only" htmlFor={`p-${l.key}`}>Price</label>
                      <MoneyInput id={`p-${l.key}`} prefix={cur} value={Number.isFinite(l.unitPrice) ? l.unitPrice : ''}
                        onChange={e => setLine(l.key, { unitPrice: e.target.value === '' ? NaN : Number(e.target.value) })} invalid={!!errors[`p-${l.key}`]} />
                    </div>
                    <p className="self-center text-right font-medium tabular-nums md:self-start md:pt-2.5">{formatMoney(round2((l.qty || 0) * (l.unitPrice || 0)), cur)}</p>
                    <IconButton label={`Remove ${l.description || 'line'}`} tone="danger" className="justify-self-end md:mt-0.5"
                      onClick={() => { touched.current = true; setLines(ls => ls.filter(x => x.key !== l.key)) }}><Trash2 size={16} /></IconButton>
                  </li>
                )
              })}
            </ul>
          )}
          <div className="grid gap-5 border-t border-line p-5 md:grid-cols-2">
            <Field label="Notes on the invoice (optional)" htmlFor="if-notes">
              <Textarea id="if-notes" value={form.notes} onChange={e => update({ notes: e.target.value })} placeholder="e.g. delivery address, PO number" />
            </Field>
            <div className="space-y-2 text-sm">
              <Row label="Subtotal" value={formatMoney(subtotal, cur)} />
              <div className="flex items-center justify-between gap-3">
                <label htmlFor="if-disc" className="text-ink-muted">Discount</label>
                <MoneyInput id="if-disc" prefix={cur} className="h-9 w-44" value={form.discount || ''} placeholder="0.00" onChange={e => update({ discount: Number(e.target.value) || 0 })} />
              </div>
              <div className="flex items-center justify-between gap-3">
                <label htmlFor="if-tax" className="text-ink-muted">VAT %</label>
                <div className="w-24"><Input id="if-tax" type="number" min="0" step="any" className="h-9 text-right" value={form.taxRate || ''} placeholder="0" onChange={e => update({ taxRate: Number(e.target.value) || 0 })} /></div>
              </div>
              {tax > 0 && <Row label={`VAT ${form.taxRate}%`} value={formatMoney(tax, cur)} />}
              <div className="flex items-center justify-between border-t border-line pt-2 text-base font-semibold"><span>Total</span><span className="tabular-nums">{formatMoney(total, cur)}</span></div>
            </div>
          </div>
        </Card>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white px-4 py-3 lg:pl-64 lg:pr-8">
        <div className="mx-auto flex max-w-4xl items-center justify-end gap-2">
          <span className="mr-auto hidden text-sm sm:block">Total <b className="tabular-nums">{formatMoney(total, cur)}</b></span>
          <Button onClick={saveNow}>Save draft</Button>
          <Button variant="primary" disabled={busy} onClick={submit}>{busy ? 'Creating…' : 'Create invoice'}</Button>
        </div>
      </div>

      {picking && <ProductPicker currency={cur} onPick={addProduct} onClose={() => setPicking(false)} />}
      {newCustomer && <CustomerForm kind="company" onClose={() => setNewCustomer(false)} onSaved={id => update({ customerId: id, contactId: '' })} />}
    </div>
  )
}

const Row = ({ label, value }: { label: string; value: string }) => (
  <div className="flex items-center justify-between"><span className="text-ink-muted">{label}</span><span className="tabular-nums">{value}</span></div>
)

function ProductPicker({ currency: cur, onPick, onClose }: { currency: Currency; onPick: (p: Product) => void; onClose: () => void }) {
  const { products, currency } = useStore()
  const [q, setQ] = useState('')
  const [added, setAdded] = useState<Record<string, number>>({})
  const list = products.filter(p => p.status === 'active')
    .filter(p => !q.trim() || [p.name, p.sku, p.description, p.category].some(v => v.toLowerCase().includes(q.trim().toLowerCase())))
    .sort((a, b) => a.name.localeCompare(b.name))
  return (
    <Modal open title="Add products" onClose={onClose} footer={<Button variant="primary" onClick={onClose}>Done</Button>}>
      <div className="relative mb-3">
        <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" aria-hidden />
        <Input id="pp-search" value={q} onChange={e => setQ(e.target.value)} placeholder="Search name, SKU or description" className="pl-9" />
      </div>
      <ul className="-mx-5 divide-y divide-line">
        {list.map(p => {
          const out = p.trackStock && p.stock <= 0
          return (
            <li key={p.id}>
              <button type="button" disabled={out} onClick={() => { onPick(p); setAdded(a => ({ ...a, [p.id]: (a[p.id] ?? 0) + 1 })) }}
                className={cn('flex w-full items-start gap-3 px-5 py-3 text-left hover:bg-canvas', out && 'cursor-not-allowed opacity-50')}>
                <ProductThumb product={p} size={40} />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{p.name}</span>
                  {p.description && <span className="block text-xs text-ink-muted">{p.description}</span>}
                  <span className="block text-xs text-ink-muted">{p.sku} · {!p.trackStock ? 'Service' : out ? 'Out of stock' : `${formatNumber(p.stock)} in stock`}</span>
                </span>
                <span className="text-right">
                  <span className="block text-sm font-medium tabular-nums">{formatMoney(productPrice(p, cur, currency), cur)}</span>
                  {added[p.id] && <span className="mt-1 inline-block rounded-full bg-brand px-2 text-xs font-semibold text-white">+{added[p.id]}</span>}
                </span>
              </button>
            </li>
          )
        })}
        {list.length === 0 && <li className="px-5 py-6 text-center text-sm text-ink-muted">No products match.</li>}
      </ul>
    </Modal>
  )
}
