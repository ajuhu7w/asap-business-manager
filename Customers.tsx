import { useEffect, useMemo, useState } from 'react'
import { ArrowDownAZ, ArrowUpZA, Building2, Mail, MapPin, MessageCircle, Pencil, Phone, Plus, Search, UserRound, Users } from 'lucide-react'
import type { Contact, ContactInput, Customer, CustomerInput, CustomerInvoice, CustomerKind } from './types'
import { errorText, useStore, useToast } from './store'
import { Button, IconButton } from './Button'
import { Badge } from './Badge'
import { Card, EmptyState, PageHeader } from './Card'
import { Field, Input } from './Field'
import { Modal } from './Modal'
import { cn } from './format'
import { whatsappNumber } from './receipt'

type Filter = 'all' | CustomerKind
const digits = (s: string) => s.replace(/\D/g, '')

export function CustomersPage() {
  const { customers } = useStore()
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [dir, setDir] = useState<'asc' | 'desc'>('asc')
  const [openId, setOpenId] = useState<string | null>(null)
  const [editing, setEditing] = useState<{ customer?: Customer; kind: CustomerKind } | null>(null)

  const list = useMemo(() => {
    const q = search.trim().toLowerCase()
    const qd = digits(q)
    return customers
      .filter(c => filter === 'all' || c.kind === filter)
      .filter(c => {
        if (!q) return true
        if (c.name.toLowerCase().includes(q) || c.email.toLowerCase().includes(q)) return true
        if (c.contacts.some(k => k.name.toLowerCase().includes(q) || k.email.toLowerCase().includes(q))) return true
        if (qd.length >= 3 && [c.phone, ...c.contacts.map(k => k.phone)].some(p => digits(p).includes(qd))) return true
        return false
      })
      .sort((a, b) => (dir === 'asc' ? 1 : -1) * a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))
  }, [customers, search, filter, dir])

  const counts = { all: customers.length, company: customers.filter(c => c.kind === 'company').length, person: customers.filter(c => c.kind === 'person').length }
  const open = customers.find(c => c.id === openId) ?? null

  return (
    <>
      <PageHeader title="Customers" description="Companies with their contact persons, and individual customers."
        actions={<>
          <Button icon={<UserRound size={16} />} onClick={() => setEditing({ kind: 'person' })}>Add individual</Button>
          <Button variant="primary" icon={<Plus size={16} />} onClick={() => setEditing({ kind: 'company' })}>Add company</Button>
        </>} />

      <Card>
        <div className="flex items-center gap-3 border-b border-line p-4">
          <div className="relative min-w-0 flex-1">
            <label htmlFor="cust-search" className="sr-only">Search customers</label>
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" aria-hidden />
            <input id="cust-search" type="search" value={search} onChange={e => setSearch(e.target.value)}
              placeholder="Search name, contact or phone"
              className="h-10 w-full rounded-lg border border-line bg-white pl-9 pr-3 text-[15px] placeholder:text-ink-muted/70 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15" />
          </div>
          <Button icon={dir === 'asc' ? <ArrowDownAZ size={16} /> : <ArrowUpZA size={16} />} onClick={() => setDir(d => (d === 'asc' ? 'desc' : 'asc'))}>
            {dir === 'asc' ? 'A–Z' : 'Z–A'}
          </Button>
        </div>

        <div className="flex items-center justify-between gap-3 px-4 pt-3">
          <div role="tablist" aria-label="Customer type" className="inline-flex rounded-lg bg-canvas p-1 text-sm">
            {([['all', 'All'], ['company', 'Companies'], ['person', 'Individuals']] as const).map(([k, label]) => (
              <button key={k} role="tab" aria-selected={filter === k} type="button" onClick={() => setFilter(k)}
                className={cn('rounded-md px-3 py-1.5 font-medium', filter === k ? 'bg-white text-ink shadow-sm' : 'text-ink-muted hover:text-ink')}>
                {label} ({counts[k]})
              </button>
            ))}
          </div>
        </div>

        {list.length === 0 ? (
          <EmptyState icon={<Users size={20} />} title={search ? 'No customers match' : 'No customers yet'}
            description={search ? 'Try another name or phone number.' : 'Add your first company or individual customer.'} />
        ) : (
          <ul className="mt-3 divide-y divide-line border-t border-line">
            {list.map(c => {
              const main = c.contacts[0]
              const phone = c.phone || main?.phone
              return (
                <li key={c.id}>
                  <button type="button" onClick={() => setOpenId(c.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-canvas">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-line bg-canvas text-ink-muted">
                      {c.kind === 'person' ? <UserRound size={18} /> : <Building2 size={18} />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{c.name}</span>
                      <span className="block truncate text-sm text-ink-muted">
                        {c.kind === 'person' ? 'Individual' : main ? `${main.name}${main.position ? ` · ${main.position}` : ''}` : 'No contact person yet'}
                      </span>
                    </span>
                    <span className="hidden text-sm text-ink-muted sm:block">{phone}</span>
                    {c.kind === 'company' && <Badge className="hidden md:inline-flex">{c.contacts.length} {c.contacts.length === 1 ? 'contact' : 'contacts'}</Badge>}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </Card>

      <CustomerDetails customer={open} onClose={() => setOpenId(null)} onEdit={c => setEditing({ customer: c, kind: c.kind })} />
      {editing && <CustomerForm customer={editing.customer} kind={editing.kind} onClose={() => setEditing(null)} onSaved={id => setOpenId(id)} />}
    </>
  )
}

/* ---------- details ---------- */
function CustomerDetails({ customer, onClose, onEdit }: { customer: Customer | null; onClose: () => void; onEdit: (c: Customer) => void }) {
  const { loadCustomerInvoices } = useStore()
  const [invoices, setInvoices] = useState<CustomerInvoice[] | null>(null)
  const [contactForm, setContactForm] = useState<{ contact?: Contact } | null>(null)
  const id = customer?.id
  useEffect(() => {
    if (!id) return
    let cancelled = false
    setInvoices(null)
    loadCustomerInvoices(id).then(r => { if (!cancelled) setInvoices(r) }).catch(() => { if (!cancelled) setInvoices([]) })
    return () => { cancelled = true }
  }, [id, loadCustomerInvoices])
  if (!customer) return null
  const company = customer.kind === 'company'
  const open = (invoices ?? []).filter(i => i.kind === 'invoice' && i.status === 'unpaid')

  return (
    <>
      <Modal open variant="drawer" title={company ? 'Company' : 'Customer'} onClose={onClose}
        footer={<Button icon={<Pencil size={16} />} onClick={() => onEdit(customer)}>Edit {company ? 'company' : 'customer'}</Button>}>
        <div className="flex items-start gap-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-line bg-canvas text-ink-muted">
            {company ? <Building2 size={22} /> : <UserRound size={22} />}
          </span>
          <div className="min-w-0">
            <h3 className="text-lg font-semibold leading-snug">{customer.name}</h3>
            <Badge className="mt-1">{company ? 'Company' : 'Individual'}</Badge>
          </div>
        </div>

        <dl className="mt-5 space-y-2 text-sm">
          {customer.address && <InfoRow icon={<MapPin size={15} />} value={customer.address} />}
          {customer.phone && <InfoRow icon={<Phone size={15} />} value={<ContactLinks phone={customer.phone} />} />}
          {customer.email && <InfoRow icon={<Mail size={15} />} value={<a className="text-brand hover:underline" href={`mailto:${customer.email}`}>{customer.email}</a>} />}
          {(customer.registrationNo || customer.taxId) && (
            <p className="text-ink-muted">{[customer.registrationNo && `KKF ${customer.registrationNo}`, customer.taxId && `Tax ID ${customer.taxId}`].filter(Boolean).join(' · ')}</p>
          )}
        </dl>

        {company && (
          <>
            <div className="mb-2 mt-6 flex items-center justify-between">
              <h4 className="text-sm font-semibold">Contact persons ({customer.contacts.length})</h4>
              <Button size="sm" icon={<Plus size={15} />} onClick={() => setContactForm({})}>Add contact</Button>
            </div>
            {customer.contacts.length === 0 ? <p className="text-sm text-ink-muted">No contact persons yet.</p> : (
              <ul className="divide-y divide-line rounded-lg border border-line">
                {customer.contacts.map(k => (
                  <li key={k.id} className="flex items-start gap-3 px-4 py-3 text-sm">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{k.name}{k.position && <span className="font-normal text-ink-muted"> · {k.position}</span>}</p>
                      {k.phone && <ContactLinks phone={k.phone} />}
                      {k.email && <a className="block truncate text-brand hover:underline" href={`mailto:${k.email}`}>{k.email}</a>}
                    </div>
                    <IconButton label={`Edit ${k.name}`} onClick={() => setContactForm({ contact: k })}><Pencil size={15} /></IconButton>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}

        <h4 className="mb-2 mt-6 text-sm font-semibold">Invoices and receipts</h4>
        {invoices === null ? <p className="text-sm text-ink-muted">Loading…</p>
          : invoices.length === 0 ? <p className="text-sm text-ink-muted">Nothing yet.</p>
          : (
            <>
              {open.length > 0 && <p className="mb-2 text-sm"><b className="text-brand">{open.length} open {open.length === 1 ? 'invoice' : 'invoices'}</b></p>}
              <ul className="divide-y divide-line rounded-lg border border-line">
                {invoices.map(i => (
                  <li key={i.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                    <span className="min-w-0">
                      <span className="block font-medium">{i.number}</span>
                      <span className="block text-xs text-ink-muted">{new Date(i.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                    </span>
                    <span className="text-right">
                      <span className="block font-medium tabular-nums">{i.currency} {i.total.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                      <InvoiceStatus inv={i} />
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
      </Modal>
      {contactForm && <ContactForm customer={customer} contact={contactForm.contact} onClose={() => setContactForm(null)} />}
    </>
  )
}

function InvoiceStatus({ inv }: { inv: CustomerInvoice }) {
  if (inv.status === 'void') return <Badge>Cancelled</Badge>
  if (inv.status === 'paid') return <Badge tone="green">Paid</Badge>
  if (inv.paid > 0) return <Badge tone="amber">Part paid</Badge>
  const overdue = inv.dueDate && inv.dueDate < new Date().toISOString().slice(0, 10)
  return <Badge tone={overdue ? 'red' : 'neutral'}>{overdue ? 'Overdue' : 'Open'}</Badge>
}

const InfoRow = ({ icon, value }: { icon: React.ReactNode; value: React.ReactNode }) => (
  <div className="flex items-start gap-2"><span className="mt-0.5 text-ink-muted">{icon}</span><span className="min-w-0">{value}</span></div>
)

function ContactLinks({ phone }: { phone: string }) {
  const wa = whatsappNumber(phone)
  return (
    <span className="flex flex-wrap items-center gap-x-3">
      <a className="text-brand hover:underline" href={`tel:${phone.replace(/[^\d+]/g, '')}`}>{phone}</a>
      {wa && <a className="inline-flex items-center gap-1 text-xs text-ink-muted hover:text-ink" href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer"><MessageCircle size={13} /> WhatsApp</a>}
    </span>
  )
}

/* ---------- forms ---------- */
export function CustomerForm({ customer, kind, onClose, onSaved }: { customer?: Customer; kind: CustomerKind; onClose: () => void; onSaved: (id: string) => void }) {
  const { customers, saveCustomer, saveContact } = useStore()
  const notify = useToast()
  const company = kind === 'company'
  const [f, setF] = useState<CustomerInput>({
    kind, name: customer?.name ?? '', address: customer?.address ?? '', phone: customer?.phone ?? '', email: customer?.email ?? '',
    registrationNo: customer?.registrationNo ?? '', taxId: customer?.taxId ?? '',
  })
  const [first, setFirst] = useState<ContactInput>({ firstName: '', lastName: '', position: '', phone: '', email: '' })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const set = (k: keyof CustomerInput) => (e: React.ChangeEvent<HTMLInputElement>) => { setF({ ...f, [k]: e.target.value }); setErrors({}) }

  const save = async (e?: React.FormEvent) => {
    e?.preventDefault()
    if (busy) return
    const errs: Record<string, string> = {}
    const name = f.name.trim()
    if (!name) errs.name = company ? 'Enter the company name.' : 'Enter the customer\'s name.'
    else if (customers.some(c => c.id !== customer?.id && c.name.trim().toLowerCase() === name.toLowerCase())) errs.name = `"${name}" is already in your customers.`
    if (f.email.trim() && !/^\S+@\S+\.\S+$/.test(f.email.trim())) errs.email = 'This email address doesn\'t look right.'
    if (!customer && company && (first.lastName || first.phone || first.email || first.position) && !first.firstName.trim()) errs.firstName = 'Enter the contact\'s first name.'
    setErrors(errs)
    if (Object.keys(errs).length) return
    setBusy(true)
    try {
      const id = await saveCustomer({ ...f, name }, customer?.id)
      if (!customer && company && first.firstName.trim()) await saveContact(id, first)
      notify(customer ? 'Customer updated' : `${name} added`)
      onClose(); onSaved(id)
    } catch (err) { notify(errorText(err), 'error') } finally { setBusy(false) }
  }

  return (
    <Modal open title={customer ? `Edit ${company ? 'company' : 'customer'}` : company ? 'Add company' : 'Add individual customer'} onClose={onClose}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={busy} onClick={() => save()}>{busy ? 'Saving…' : 'Save'}</Button></>}>
      <form onSubmit={save} className="flex flex-col gap-4">
        <Field label={company ? 'Company name' : 'Full name'} htmlFor="cf-name" error={errors.name}>
          <Input id="cf-name" value={f.name} onChange={set('name')} invalid={!!errors.name} />
        </Field>
        <Field label="Address (optional)" htmlFor="cf-address"><Input id="cf-address" value={f.address} onChange={set('address')} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Phone" htmlFor="cf-phone"><Input id="cf-phone" type="tel" value={f.phone} onChange={set('phone')} placeholder="e.g. 8123456" /></Field>
          <Field label="Email" htmlFor="cf-email" error={errors.email}><Input id="cf-email" type="email" value={f.email} onChange={set('email')} invalid={!!errors.email} /></Field>
        </div>
        {company && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="KKF number (optional)" htmlFor="cf-reg"><Input id="cf-reg" value={f.registrationNo} onChange={set('registrationNo')} /></Field>
            <Field label="Tax ID (optional)" htmlFor="cf-tax"><Input id="cf-tax" value={f.taxId} onChange={set('taxId')} /></Field>
          </div>
        )}
        {company && !customer && (
          <fieldset className="rounded-lg border border-line p-4">
            <legend className="px-1 text-sm font-semibold">First contact person (optional)</legend>
            <ContactFields value={first} onChange={v => { setFirst(v); setErrors({}) }} prefix="cf-k" errors={errors} />
          </fieldset>
        )}
        <button type="submit" hidden />
      </form>
    </Modal>
  )
}

function ContactFields({ value, onChange, prefix, errors }: { value: ContactInput; onChange: (v: ContactInput) => void; prefix: string; errors: Record<string, string> }) {
  const set = (k: keyof ContactInput) => (e: React.ChangeEvent<HTMLInputElement>) => onChange({ ...value, [k]: e.target.value })
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="First name" htmlFor={`${prefix}-first`} error={errors.firstName}><Input id={`${prefix}-first`} value={value.firstName} onChange={set('firstName')} invalid={!!errors.firstName} /></Field>
      <Field label="Last name" htmlFor={`${prefix}-last`}><Input id={`${prefix}-last`} value={value.lastName} onChange={set('lastName')} /></Field>
      <Field label="Position" htmlFor={`${prefix}-pos`} className="sm:col-span-2"><Input id={`${prefix}-pos`} value={value.position} onChange={set('position')} placeholder="e.g. Facility manager" /></Field>
      <Field label="Phone" htmlFor={`${prefix}-phone`}><Input id={`${prefix}-phone`} type="tel" value={value.phone} onChange={set('phone')} /></Field>
      <Field label="Email" htmlFor={`${prefix}-email`} error={errors.contactEmail}><Input id={`${prefix}-email`} type="email" value={value.email} onChange={set('email')} invalid={!!errors.contactEmail} /></Field>
    </div>
  )
}

function ContactForm({ customer, contact, onClose }: { customer: Customer; contact?: Contact; onClose: () => void }) {
  const { saveContact } = useStore()
  const notify = useToast()
  const [v, setV] = useState<ContactInput>({
    firstName: contact?.firstName ?? '', lastName: contact?.lastName ?? '', position: contact?.position ?? '', phone: contact?.phone ?? '', email: contact?.email ?? '',
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const save = async (e?: React.FormEvent) => {
    e?.preventDefault()
    if (busy) return
    const errs: Record<string, string> = {}
    if (!v.firstName.trim()) errs.firstName = 'Enter the first name.'
    if (v.email.trim() && !/^\S+@\S+\.\S+$/.test(v.email.trim())) errs.contactEmail = 'This email address doesn\'t look right.'
    setErrors(errs)
    if (Object.keys(errs).length) return
    setBusy(true)
    try {
      await saveContact(customer.id, v, contact?.id)
      notify(contact ? 'Contact updated' : 'Contact added')
      onClose()
    } catch (err) { notify(errorText(err), 'error') } finally { setBusy(false) }
  }
  return (
    <Modal open title={contact ? 'Edit contact person' : `Add contact to ${customer.name}`} onClose={onClose}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={busy} onClick={() => save()}>{busy ? 'Saving…' : 'Save'}</Button></>}>
      <form onSubmit={save}>
        <ContactFields value={v} onChange={x => { setV(x); setErrors({}) }} prefix="ct" errors={errors} />
        <button type="submit" hidden />
      </form>
    </Modal>
  )
}
