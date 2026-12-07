import { useEffect, useMemo, useState } from 'react'
import { FileText, Plus, Search, Trash2 } from 'lucide-react'
import type { InvoiceDraft, InvoiceSummary, InvoiceTab } from './types'
import { errorText, useNav, useStore, useToast } from './store'
import { Button, IconButton } from './Button'
import { Badge } from './Badge'
import { Card, EmptyState, PageHeader } from './Card'
import { cn } from './format'
import { STATE_LABEL, STATE_TONE, formatDay, formatMoney, invoiceState, outstanding, round2 } from './money'

const TABS: { key: InvoiceTab; label: string }[] = [
  { key: 'all', label: 'All Invoices' },
  { key: 'drafts', label: 'Drafts' },
  { key: 'sent', label: 'Sent' },
  { key: 'partial', label: 'Partially Paid' },
  { key: 'paid', label: 'Paid' },
  { key: 'overdue', label: 'Overdue' },
  { key: 'cancelled', label: 'Cancelled' },
]

const inTab = (i: InvoiceSummary, tab: InvoiceTab) => {
  const s = invoiceState(i)
  switch (tab) {
    case 'all': return true
    case 'sent': return s === 'open'
    case 'partial': return i.status === 'unpaid' && i.paid > 0
    case 'paid': return s === 'paid'
    case 'overdue': return s === 'overdue'
    case 'cancelled': return s === 'cancelled'
    default: return false
  }
}

export function InvoicesPage() {
  const { loadInvoices, loadDrafts, deleteDraft, customers } = useStore()
  const { go } = useNav()
  const notify = useToast()
  const [tab, setTab] = useState<InvoiceTab>(() => (sessionStorageGet('asap-inv-tab') as InvoiceTab) || 'all')
  const [search, setSearch] = useState('')
  const [invoices, setInvoices] = useState<InvoiceSummary[] | null>(null)
  const [drafts, setDrafts] = useState<InvoiceDraft[]>([])
  const [error, setError] = useState<string | null>(null)

  const load = () => {
    setError(null)
    Promise.all([loadInvoices(), loadDrafts()])
      .then(([i, d]) => { setInvoices(i); setDrafts(d) })
      .catch(e => setError(errorText(e)))
  }
  useEffect(load, [loadInvoices, loadDrafts])
  useEffect(() => { sessionStorageSet('asap-inv-tab', tab) }, [tab])

  const q = search.trim().toLowerCase()
  const rows = useMemo(() => (invoices ?? [])
    .filter(i => inTab(i, tab))
    .filter(i => !q || [i.number, i.customerName, i.contactName].some(v => v.toLowerCase().includes(q))), [invoices, tab, q])
  const draftRows = drafts.filter(d => !q || customerName(d).toLowerCase().includes(q))
  function customerName(d: InvoiceDraft) { return customers.find(c => c.id === d.form.customerId)?.name ?? 'No customer yet' }

  const count = (t: InvoiceTab) => (t === 'drafts' ? drafts.length : (invoices ?? []).filter(i => inTab(i, t)).length)
  const openTotals = useMemo(() => {
    const by: Record<string, number> = {}
    for (const i of invoices ?? []) if (i.status === 'unpaid') by[i.currency] = round2((by[i.currency] ?? 0) + outstanding(i))
    return Object.entries(by)
  }, [invoices])

  const removeDraft = async (id: string) => {
    try { await deleteDraft(id); setDrafts(d => d.filter(x => x.id !== id)); notify('Draft deleted') } catch (e) { notify(errorText(e), 'error') }
  }

  return (
    <>
      <PageHeader title="Invoices" description={openTotals.length ? `Still to be paid: ${openTotals.map(([c, v]) => formatMoney(v, c)).join(' · ')}` : 'Your invoices and their payments.'}
        actions={<Button variant="primary" icon={<Plus size={16} />} onClick={() => go('invoice-new')}>New invoice</Button>} />

      <Card>
        <div className="border-b border-line p-4">
          <div className="relative">
            <label htmlFor="inv-list-search" className="sr-only">Search invoices</label>
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" aria-hidden />
            <input id="inv-list-search" type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search number, company or contact"
              className="h-10 w-full rounded-lg border border-line bg-white pl-9 pr-3 text-[15px] placeholder:text-ink-muted/70 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15" />
          </div>
        </div>
        <div role="tablist" aria-label="Invoice status" className="flex gap-1 overflow-x-auto border-b border-line px-2">
          {TABS.map(t => (
            <button key={t.key} role="tab" type="button" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
              className={cn('-mb-px shrink-0 whitespace-nowrap border-b-2 px-3 py-3 text-sm font-medium',
                tab === t.key ? 'border-brand text-brand' : 'border-transparent text-ink-muted hover:text-ink')}>
              {t.label} <span className={cn('ml-1 rounded-full px-1.5 text-xs', tab === t.key ? 'bg-brand-soft' : 'bg-canvas')}>{invoices ? count(t.key) : '·'}</span>
            </button>
          ))}
        </div>

        {error ? (
          <div className="p-6 text-sm"><p className="text-brand">{error}</p><Button className="mt-3" onClick={load}>Try again</Button></div>
        ) : invoices === null ? (
          <p className="p-6 text-sm text-ink-muted">Loading invoices…</p>
        ) : tab === 'drafts' ? (
          draftRows.length === 0 ? <EmptyState icon={<FileText size={20} />} title="No drafts" description="Invoices you start but don't finish are saved here automatically." /> : (
            <ul className="divide-y divide-line">
              {draftRows.map(d => {
                const total = d.form.lines.reduce((s, l) => s + l.qty * l.unitPrice, 0)
                return (
                  <li key={d.id} className="flex items-center gap-3 px-4 py-3">
                    <button type="button" className="min-w-0 flex-1 text-left" onClick={() => go('invoice-new', { editingId: d.id })}>
                      <span className="block truncate font-medium">{customerName(d)}</span>
                      <span className="block text-sm text-ink-muted">Draft · {d.form.lines.length} {d.form.lines.length === 1 ? 'line' : 'lines'} · saved {formatDay(d.updatedAt)}</span>
                    </button>
                    <span className="text-sm font-medium tabular-nums">{formatMoney(total, d.form.currency)}</span>
                    <Button size="sm" onClick={() => go('invoice-new', { editingId: d.id })}>Continue</Button>
                    <IconButton label="Delete draft" tone="danger" onClick={() => removeDraft(d.id)}><Trash2 size={16} /></IconButton>
                  </li>
                )
              })}
            </ul>
          )
        ) : rows.length === 0 ? (
          <EmptyState icon={<FileText size={20} />} title={q ? 'No invoices match' : 'No invoices here'} description={q ? 'Try another search.' : 'Invoices in this status will show up here.'} />
        ) : (
          <>
            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-ink-muted">
                    {['Invoice', 'Company', 'Contact', 'Date', 'Due', 'Cur.', 'Total', 'Paid', 'Outstanding', 'Status'].map((h, i) => (
                      <th key={h} className={cn('px-4 py-2.5 font-medium', i >= 6 && i <= 8 && 'text-right')}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {rows.map(i => {
                    const s = invoiceState(i)
                    return (
                      <tr key={i.id} className="cursor-pointer hover:bg-canvas" onClick={() => go('invoice-view', { editingId: i.id })}>
                        <td className="px-4 py-3 font-medium"><a href={`#invoice-view=${i.id}`} onClick={e => { e.preventDefault(); go('invoice-view', { editingId: i.id }) }}>{i.number}</a></td>
                        <td className="max-w-[14rem] truncate px-4 py-3">{i.customerName}</td>
                        <td className="max-w-[10rem] truncate px-4 py-3 text-ink-muted">{i.contactName || '—'}</td>
                        <td className="whitespace-nowrap px-4 py-3">{formatDay(i.issueDate)}</td>
                        <td className={cn('whitespace-nowrap px-4 py-3', s === 'overdue' && 'text-brand')}>{formatDay(i.dueDate)}</td>
                        <td className="px-4 py-3">{i.currency}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">{fmtN(i.total)}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">{fmtN(i.status === 'void' ? 0 : i.paid)}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-right font-medium tabular-nums">{fmtN(outstanding(i))}</td>
                        <td className="px-4 py-3"><Badge tone={STATE_TONE[s]}>{STATE_LABEL[s]}</Badge></td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <ul className="divide-y divide-line lg:hidden">
              {rows.map(i => {
                const s = invoiceState(i)
                return (
                  <li key={i.id}>
                    <button type="button" onClick={() => go('invoice-view', { editingId: i.id })} className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-canvas">
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium">{i.number} · <span className="font-normal">{i.customerName}</span></span>
                        <span className="block text-xs text-ink-muted">{formatDay(i.issueDate)} · due {formatDay(i.dueDate)}{i.contactName ? ` · ${i.contactName}` : ''}</span>
                      </span>
                      <span className="text-right">
                        <span className="block font-medium tabular-nums">{formatMoney(i.total, i.currency)}</span>
                        {outstanding(i) > 0 && outstanding(i) < i.total && <span className="block text-xs text-ink-muted">open {fmtN(outstanding(i))}</span>}
                        <Badge tone={STATE_TONE[s]} className="mt-1">{STATE_LABEL[s]}</Badge>
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </>
        )}
      </Card>
    </>
  )
}

const fmtN = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
function sessionStorageGet(k: string) { try { return sessionStorage.getItem(k) } catch { return null } }
function sessionStorageSet(k: string, v: string) { try { sessionStorage.setItem(k, v) } catch { /* blocked */ } }
