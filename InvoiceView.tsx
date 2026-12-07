import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowLeft, Ban, Copy, Download, Mail, MessageCircle, Printer, Send, Share2, Wallet } from 'lucide-react'
import type { Business, Currency, Customer, InvoiceDetail, PayMethod } from './types'
import { errorText, useNav, useStore, useToast } from './store'
import { Button } from './Button'
import { Badge } from './Badge'
import { Card } from './Card'
import { Field, Input, MoneyInput, Select, Textarea } from './Field'
import { Modal } from './Modal'
import { cn } from './format'
import { STATE_LABEL, STATE_TONE, formatDay, formatMoney, invoiceState, outstanding, rateSrd, round2, todayIso } from './money'
import { buildInvoicePdf, invoiceFileName, invoiceMessage, invoiceText } from './invoicePdf'
import { METHOD_LABELS, whatsappLink, whatsappNumber } from './receipt'

export function InvoiceViewPage() {
  const { editingId, go } = useNav()
  const { loadInvoice, business, customers, markSent } = useStore()
  const notify = useToast()
  const [inv, setInv] = useState<InvoiceDetail | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [modal, setModal] = useState<'pay' | 'whatsapp' | 'email' | 'cancel' | null>(null)
  const [pdfBusy, setPdfBusy] = useState(false)

  const load = useCallback(() => {
    if (!editingId) return
    setError(null)
    loadInvoice(editingId).then(setInv).catch(e => setError(errorText(e)))
  }, [editingId, loadInvoice])
  useEffect(load, [load])

  if (error) return <Card className="p-6"><p className="text-brand">{error}</p><Button className="mt-3" onClick={() => go('invoices')}>Back to invoices</Button></Card>
  if (!inv || !business) return <p className="py-10 text-sm text-ink-muted">Loading invoice…</p>

  const customer = customers.find(c => c.id === inv.customerId)
  const state = invoiceState(inv)
  const open = outstanding(inv)

  const pdfBlob = () => buildInvoicePdf(inv, business, customer)
  const download = async () => {
    setPdfBusy(true)
    try { saveBlob(await pdfBlob(), invoiceFileName(inv)) } catch (e) { notify(errorText(e), 'error') } finally { setPdfBusy(false) }
  }
  const sent = async () => { if (!inv.sentAt) { await markSent(inv.id).catch(() => undefined); load() } }

  return (
    <div className="mx-auto max-w-5xl">
      <Button variant="ghost" icon={<ArrowLeft size={16} />} onClick={() => go('invoices')} className="mb-4">Invoices</Button>

      <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold">{inv.number}</h1>
            <Badge tone={STATE_TONE[state]}>{STATE_LABEL[state]}</Badge>
            {inv.status !== 'void' && (inv.sentAt ? <Badge>Sent {formatDay(inv.sentAt)}</Badge> : <Badge tone="amber">Not sent yet</Badge>)}
          </div>
          <p className="mt-1 text-sm text-ink-muted">{inv.customerName}{inv.contactName ? ` · ${inv.contactName}` : ''}</p>
        </div>
        <div className="text-right">
          <p className="text-xs text-ink-muted">{inv.status === 'unpaid' ? 'Outstanding' : 'Total'}</p>
          <p className="text-2xl font-semibold tabular-nums">{formatMoney(inv.status === 'unpaid' ? open : inv.total, inv.currency)}</p>
        </div>
      </div>

      <div className="mb-5 flex flex-wrap gap-2">
        {inv.status === 'unpaid' && <Button variant="primary" icon={<Wallet size={16} />} onClick={() => setModal('pay')}>Record payment</Button>}
        <Button icon={<Download size={16} />} disabled={pdfBusy} onClick={download}>{pdfBusy ? 'Making PDF…' : 'PDF'}</Button>
        <Button icon={<Printer size={16} />} onClick={() => window.print()}>Print</Button>
        <Button icon={<MessageCircle size={16} />} onClick={() => setModal('whatsapp')}>WhatsApp</Button>
        <Button icon={<Mail size={16} />} onClick={() => setModal('email')}>Email</Button>
        <Button icon={<Copy size={16} />} onClick={() => go('invoice-new', { editingId: `dup:${inv.id}` })}>Duplicate</Button>
        {inv.status !== 'void' && <Button variant="danger" icon={<Ban size={16} />} onClick={() => setModal('cancel')}>Cancel invoice</Button>}
        {inv.status !== 'void' && !inv.sentAt && <Button variant="ghost" icon={<Send size={16} />} onClick={async () => { await sent(); notify('Marked as sent') }}>Mark as sent</Button>}
      </div>

      {inv.status === 'void' && (
        <Card className="mb-5 border-brand/30 bg-brand-soft p-4 text-sm">
          <b>Cancelled.</b> {inv.voidReason ? `Reason: ${inv.voidReason}. ` : ''}Stock from this invoice was put back. The invoice is kept on record and cannot be paid.
        </Card>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Card className="overflow-x-auto p-0"><InvoicePaper inv={inv} biz={business} customer={customer} /></Card>

        <div className="space-y-5">
          <Card className="p-4">
            <h2 className="mb-3 font-semibold">Payments</h2>
            <dl className="mb-3 space-y-1 text-sm">
              <div className="flex justify-between"><dt className="text-ink-muted">Invoice total</dt><dd className="tabular-nums">{formatMoney(inv.total, inv.currency)}</dd></div>
              <div className="flex justify-between"><dt className="text-ink-muted">Paid</dt><dd className="tabular-nums">{formatMoney(inv.status === 'void' ? 0 : inv.paid, inv.currency)}</dd></div>
              <div className="flex justify-between font-semibold"><dt>Outstanding</dt><dd className="tabular-nums">{formatMoney(open, inv.currency)}</dd></div>
            </dl>
            {inv.payments.length === 0 ? <p className="text-sm text-ink-muted">No payments yet.</p> : (
              <ul className="divide-y divide-line rounded-lg border border-line">
                {inv.payments.map(p => (
                  <li key={p.id} className="px-3 py-2.5 text-sm">
                    <div className="flex justify-between gap-2"><span>{formatDay(p.paidAt)}</span><b className="tabular-nums">{formatMoney(p.amount, inv.currency)}</b></div>
                    <p className="text-xs text-ink-muted">
                      {METHOD_LABELS[p.method as PayMethod] ?? (p.method || 'Payment')}
                      {p.currency && p.currency !== inv.currency && p.amountOriginal != null &&
                        ` · paid ${formatMoney(p.amountOriginal, p.currency)}${rateNote(p.currency, inv.currency, p.payRateSrd, p.invRateSrd)}`}
                      {p.note ? ` · ${p.note}` : ''}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          {inv.currency !== 'SRD' && (
            <Card className="p-4 text-sm">
              <p className="text-ink-muted">Rate saved on this invoice</p>
              <p className="font-medium">1 {inv.currency} = SRD {inv.fxRate}</p>
              <p className="mt-1 text-ink-muted">≈ {formatMoney(round2(inv.total * inv.fxRate), 'SRD')} at that rate</p>
            </Card>
          )}
        </div>
      </div>

      {createPortal(<div id="print-invoice" className="hidden"><InvoicePaper inv={inv} biz={business} customer={customer} /></div>, document.body)}
      {modal === 'pay' && <PaymentModal inv={inv} onClose={() => setModal(null)} onDone={load} />}
      {modal === 'whatsapp' && <WhatsAppModal inv={inv} biz={business} customer={customer} makePdf={pdfBlob} onSent={sent} onClose={() => setModal(null)} />}
      {modal === 'email' && <EmailModal inv={inv} biz={business} customer={customer} makePdf={pdfBlob} onSent={sent} onClose={() => setModal(null)} />}
      {modal === 'cancel' && <CancelModal inv={inv} onClose={() => setModal(null)} onDone={load} />}
    </div>
  )
}

const rateNote = (pay: string, inv: string, payRate: number | null, invRate: number | null) => {
  const parts: string[] = []
  if (pay !== 'SRD' && payRate) parts.push(`1 ${pay} = SRD ${payRate}`)
  if (inv !== 'SRD' && invRate) parts.push(`1 ${inv} = SRD ${invRate}`)
  return parts.length ? ` at ${parts.join(', ')}` : ''
}

function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}

/* ---------- the invoice as a document (screen + print) ---------- */
export function InvoicePaper({ inv, biz, customer }: { inv: InvoiceDetail; biz: Business; customer?: Customer }) {
  const t = invoiceText(inv.language)
  const m = (n: number) => formatMoney(n, inv.currency)
  return (
    <article className="invoice-paper relative min-w-[640px] bg-white p-8 text-[13px] text-ink">
      <header className="flex items-start justify-between gap-6 border-b border-line pb-5">
        {biz.logo ? <img src={biz.logo} alt={biz.name} className="max-h-16 max-w-[220px] object-contain" /> : <p className="text-xl font-bold">{biz.name}</p>}
        <p className="text-right text-xs leading-relaxed text-ink-muted">
          {[biz.name, biz.address, biz.phone, biz.email, biz.kkf && `${t.kkf} ${biz.kkf}`, biz.vatNumber && `${t.vatNo} ${biz.vatNumber}`].filter(Boolean).map((x, i) => <span key={i} className="block">{x}</span>)}
        </p>
      </header>
      <div className="mt-6 flex items-start justify-between gap-6">
        <div>
          <p className="text-2xl font-bold text-brand">{t.invoice}</p>
          <p className="mt-4 text-xs text-ink-muted">{t.to}</p>
          <p className="text-base font-semibold">{inv.customerName}</p>
          {[inv.customerAddress, inv.contactName && `${t.attn} ${inv.contactName}`, inv.contactPhone, customer?.registrationNo && `${t.kkf} ${customer.registrationNo}`, customer?.taxId && `${t.vatNo} ${customer.taxId}`]
            .filter(Boolean).map((x, i) => <p key={i}>{x}</p>)}
        </div>
        <dl className="grid grid-cols-[auto_auto] gap-x-4 gap-y-1 text-right">
          <dt className="text-ink-muted">{t.number}</dt><dd className="font-semibold">{inv.number}</dd>
          <dt className="text-ink-muted">{t.date}</dt><dd className="font-semibold">{formatDay(inv.issueDate, inv.language)}</dd>
          <dt className="text-ink-muted">{t.due}</dt><dd className="font-semibold">{formatDay(inv.dueDate, inv.language)}</dd>
          {inv.currency !== 'SRD' && <><dt className="text-ink-muted">{t.rate}</dt><dd className="font-semibold">1 {inv.currency} = SRD {inv.fxRate}</dd></>}
        </dl>
      </div>
      <table className="mt-6 w-full">
        <thead><tr className="bg-canvas text-left text-xs text-ink-muted">
          <th className="px-2 py-2 font-semibold">{t.desc}</th><th className="px-2 py-2 text-right font-semibold">{t.qty}</th>
          <th className="px-2 py-2 text-right font-semibold">{t.price}</th><th className="px-2 py-2 text-right font-semibold">{t.amount}</th>
        </tr></thead>
        <tbody className="divide-y divide-line">
          {inv.lines.map((l, i) => (
            <tr key={i}><td className="px-2 py-2">{l.description}</td><td className="px-2 py-2 text-right tabular-nums">{l.qty}</td>
              <td className="whitespace-nowrap px-2 py-2 text-right tabular-nums">{m(l.unitPrice)}</td><td className="whitespace-nowrap px-2 py-2 text-right tabular-nums">{m(l.lineTotal)}</td></tr>
          ))}
        </tbody>
      </table>
      <div className="mt-4 flex items-start justify-between gap-6">
        <div className="pt-2">
          {inv.status === 'paid' && <span className="inline-block -rotate-6 rounded border-4 border-emerald-600 px-4 py-1 text-2xl font-bold tracking-wider text-emerald-600">{t.paidStamp}</span>}
          {inv.status === 'void' && <span className="inline-block -rotate-6 rounded border-4 border-brand px-4 py-1 text-2xl font-bold tracking-wider text-brand">{t.voidStamp}</span>}
        </div>
        <dl className="w-64 space-y-1">
          <Tot k={t.subtotal} v={m(inv.subtotal)} />
          {inv.discount > 0 && <Tot k={t.discount} v={`- ${m(inv.discount)}`} />}
          {inv.taxAmount > 0 && <Tot k={`${t.vat} ${inv.taxRate}%`} v={m(inv.taxAmount)} />}
          <Tot k={t.total} v={m(inv.total)} bold />
          {inv.paid > 0 && inv.status !== 'void' && <><Tot k={t.paid} v={`- ${m(inv.paid)}`} /><Tot k={t.open} v={m(outstanding(inv))} bold /></>}
        </dl>
      </div>
      {inv.notes && <div className="mt-6"><p className="font-semibold">{t.notes}</p><p className="whitespace-pre-line text-ink-muted">{inv.notes}</p></div>}
      {biz.bankDetails && inv.status === 'unpaid' && (
        <div className="mt-4"><p className="font-semibold">{t.pay}</p><p className="whitespace-pre-line text-ink-muted">{biz.bankDetails}{'\n'}{t.payRef}: {inv.number}</p></div>
      )}
      <p className="mt-10 text-center text-xs text-ink-muted">{biz.footer || t.thanks}</p>
    </article>
  )
}
const Tot = ({ k, v, bold }: { k: string; v: string; bold?: boolean }) => (
  <div className={cn('flex justify-between gap-4', bold ? 'border-t border-line pt-1 text-[15px] font-semibold' : 'text-ink-muted')}><dt>{k}</dt><dd className="tabular-nums text-ink">{v}</dd></div>
)

/* ---------- record payment (any currency) ---------- */
function PaymentModal({ inv, onClose, onDone }: { inv: InvoiceDetail; onClose: () => void; onDone: () => void }) {
  const { currency: settings, addPayment } = useStore()
  const notify = useToast()
  const open = outstanding(inv)
  const [cur, setCur] = useState<Currency>(inv.currency)
  const invRateDefault = inv.currency === 'SRD' ? 1 : rateSrd(inv.currency, settings) ?? inv.fxRate
  const [invRate, setInvRate] = useState(String(invRateDefault))
  const [payRate, setPayRate] = useState('')
  const [amount, setAmount] = useState(open.toFixed(2))
  const [method, setMethod] = useState<PayMethod>('bank')
  const [date, setDate] = useState(todayIso())
  const [note, setNote] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  const other = cur !== inv.currency
  const pr = cur === 'SRD' ? 1 : Number(payRate)
  const ir = inv.currency === 'SRD' ? 1 : Number(invRate)
  const ratesOk = !other || (pr > 0 && ir > 0)
  const amountNum = Number(amount)
  const inInvoiceCur = other ? (ratesOk ? round2(amountNum * pr / ir) : NaN) : round2(amountNum)

  const switchCurrency = (next: Currency) => {
    setCur(next); setErr('')
    const p = next === 'SRD' ? 1 : rateSrd(next, settings) ?? 0
    setPayRate(next === 'SRD' ? '' : p ? String(p) : '')
    const i = inv.currency === 'SRD' ? 1 : Number(invRate) || invRateDefault
    if (next === inv.currency) setAmount(open.toFixed(2))
    else if (p && i) setAmount((open * i / p).toFixed(2))
    else setAmount('')
  }

  const save = async () => {
    if (busy) return
    if (!(amountNum > 0)) { setErr('Enter the amount received.'); return }
    if (!ratesOk) { setErr('Enter the exchange rate used for this payment.'); return }
    if (inInvoiceCur > open + 0.05) { setErr(`That is more than the ${formatMoney(open, inv.currency)} still open.`); return }
    setBusy(true)
    try {
      await addPayment(inv.id, { currency: cur, amount: round2(amountNum), payRateSrd: cur === 'SRD' ? 1 : pr, invRateSrd: inv.currency === 'SRD' ? 1 : ir, method, note: note.trim(), date })
      notify('Payment recorded'); onClose(); onDone()
    } catch (e) { notify(errorText(e), 'error') } finally { setBusy(false) }
  }

  return (
    <Modal open title={`Record payment · ${inv.number}`} onClose={onClose}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save payment'}</Button></>}>
      <div className="flex flex-col gap-4">
        <p className="rounded-lg bg-canvas px-3 py-2 text-sm">Still open: <b>{formatMoney(open, inv.currency)}</b></p>
        <div className="grid grid-cols-[120px_1fr] gap-3">
          <Field label="Paid in" htmlFor="pay-cur">
            <Select id="pay-cur" value={cur} onChange={e => switchCurrency(e.target.value as Currency)}><option>SRD</option><option>USD</option><option>EUR</option></Select>
          </Field>
          <Field label="Amount received" htmlFor="pay-amount" error={err}>
            <MoneyInput id="pay-amount" prefix={cur} value={amount} onChange={e => { setAmount(e.target.value); setErr('') }} invalid={!!err} />
          </Field>
        </div>
        {other && (
          <div className="grid gap-3 rounded-lg border border-line p-3 sm:grid-cols-2">
            {cur !== 'SRD' && <Field label={`1 ${cur} =`} htmlFor="pay-rate"><MoneyInput id="pay-rate" value={payRate} onChange={e => { setPayRate(e.target.value); setErr('') }} /></Field>}
            {inv.currency !== 'SRD' && <Field label={`1 ${inv.currency} =`} htmlFor="pay-invrate"><MoneyInput id="pay-invrate" value={invRate} onChange={e => { setInvRate(e.target.value); setErr('') }} /></Field>}
            <p className="text-sm sm:col-span-2">
              {ratesOk && amountNum > 0
                ? <>Counts as <b>{formatMoney(inInvoiceCur, inv.currency)}</b> on this invoice{inInvoiceCur < open - 0.05 ? <> · <span className="text-ink-muted">{formatMoney(round2(open - inInvoiceCur), inv.currency)} stays open</span></> : null}.</>
                : 'Enter the rates used today.'}
              <span className="block text-xs text-ink-muted">Both the amount received and these rates are saved with the payment.</span>
            </p>
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Method" htmlFor="pay-method">
            <Select id="pay-method" value={method} onChange={e => setMethod(e.target.value as PayMethod)}>
              <option value="bank">Bank transfer</option><option value="cash">Cash</option><option value="card">Card</option><option value="other">Other</option>
            </Select>
          </Field>
          <Field label="Date" htmlFor="pay-date"><Input id="pay-date" type="date" value={date} max={todayIso()} onChange={e => setDate(e.target.value)} /></Field>
        </div>
        <Field label="Reference / note (optional)" htmlFor="pay-note"><Input id="pay-note" value={note} onChange={e => setNote(e.target.value)} placeholder="e.g. bank reference" /></Field>
      </div>
    </Modal>
  )
}

/* ---------- sending ---------- */
function WhatsAppModal({ inv, biz, customer, makePdf, onSent, onClose }: { inv: InvoiceDetail; biz: Business; customer?: Customer; makePdf: () => Promise<Blob>; onSent: () => void; onClose: () => void }) {
  const notify = useToast()
  const contact = customer?.contacts.find(k => k.id === inv.contactId)
  const [phone, setPhone] = useState(contact?.phone || inv.contactPhone || customer?.phone || '')
  const [busy, setBusy] = useState(false)
  const number = whatsappNumber(phone)
  const text = invoiceMessage(inv, biz)
  const canShareFiles = typeof navigator !== 'undefined' && 'canShare' in navigator

  const sharePdf = async () => {
    setBusy(true)
    try {
      const file = new File([await makePdf()], invoiceFileName(inv), { type: 'application/pdf' })
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], text })
        onSent(); onClose()
      } else {
        saveBlob(file, file.name)
        notify('PDF downloaded. Attach it in WhatsApp.')
      }
    } catch (e) { if ((e as Error).name !== 'AbortError') notify(errorText(e), 'error') } finally { setBusy(false) }
  }

  return (
    <Modal open title="Send by WhatsApp" onClose={onClose} footer={<Button onClick={onClose}>Close</Button>}>
      <div className="flex flex-col gap-4">
        <Field label="WhatsApp number" htmlFor="wa-phone" error={phone && !number ? 'Enter a valid number, e.g. 8123456.' : undefined}>
          <Input id="wa-phone" type="tel" value={phone} onChange={e => setPhone(e.target.value)} invalid={!!phone && !number} />
        </Field>
        <a href={number ? whatsappLink(number, text) : undefined} target="_blank" rel="noreferrer" onClick={() => number && onSent()}
          className={cn('flex h-11 items-center justify-center gap-2 rounded-lg text-sm font-semibold text-white', number ? 'bg-[#1FA855] hover:bg-[#178a45]' : 'pointer-events-none bg-[#1FA855]/40')}>
          <MessageCircle size={18} /> Open chat with the invoice message
        </a>
        <Button icon={<Share2 size={16} />} disabled={busy} onClick={sharePdf}>{busy ? 'Making PDF…' : canShareFiles ? 'Share the PDF file…' : 'Download PDF to attach'}</Button>
        <p className="text-xs text-ink-muted">
          The chat opens with the invoice amount, due date and your bank details typed in. To send the PDF itself, use “Share the PDF file” on your phone and pick WhatsApp. Fully automatic sending needs the WhatsApp Business API, which isn't set up.
        </p>
      </div>
    </Modal>
  )
}

function EmailModal({ inv, biz, customer, makePdf, onSent, onClose }: { inv: InvoiceDetail; biz: Business; customer?: Customer; makePdf: () => Promise<Blob>; onSent: () => void; onClose: () => void }) {
  const contact = customer?.contacts.find(k => k.id === inv.contactId)
  const [to, setTo] = useState(contact?.email || customer?.email || '')
  const nl = inv.language === 'nl'
  const [subject, setSubject] = useState(`${nl ? 'Factuur' : 'Invoice'} ${inv.number} – ${biz.name}`)
  const [body, setBody] = useState(invoiceMessage(inv, biz).replace(/\*/g, ''))
  const [busy, setBusy] = useState(false)
  const valid = /^\S+@\S+\.\S+$/.test(to.trim())
  const send = async () => {
    setBusy(true)
    try { saveBlob(await makePdf(), invoiceFileName(inv)) } finally { setBusy(false) }
    window.location.href = `mailto:${encodeURIComponent(to.trim())}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
    onSent(); onClose()
  }
  return (
    <Modal open title="Send by email" onClose={onClose}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!valid || busy} onClick={send}>{busy ? 'Making PDF…' : 'Open email'}</Button></>}>
      <div className="flex flex-col gap-4">
        <Field label="To" htmlFor="em-to" error={to && !valid ? 'Enter a valid email address.' : undefined}><Input id="em-to" type="email" value={to} onChange={e => setTo(e.target.value)} /></Field>
        <Field label="Subject" htmlFor="em-subject"><Input id="em-subject" value={subject} onChange={e => setSubject(e.target.value)} /></Field>
        <Field label="Message" htmlFor="em-body"><Textarea id="em-body" rows={8} value={body} onChange={e => setBody(e.target.value)} /></Field>
        <p className="text-xs text-ink-muted">Your email app opens with this message, and the PDF is downloaded at the same time. Attach the PDF before sending. Sending straight from ASAP needs an email service, which isn't set up.</p>
      </div>
    </Modal>
  )
}

function CancelModal({ inv, onClose, onDone }: { inv: InvoiceDetail; onClose: () => void; onDone: () => void }) {
  const { voidInvoice } = useStore()
  const notify = useToast()
  const [reason, setReason] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const run = async () => {
    if (!reason.trim()) { setErr('Write why this invoice is cancelled. It is kept on record.'); return }
    setBusy(true)
    try { await voidInvoice(inv.id, reason.trim()); notify(`${inv.number} cancelled`); onClose(); onDone() } catch (e) { notify(errorText(e), 'error') } finally { setBusy(false) }
  }
  return (
    <Modal open title={`Cancel ${inv.number}`} onClose={onClose}
      footer={<><Button onClick={onClose}>Keep invoice</Button><Button variant="primary" disabled={busy} onClick={run}>{busy ? 'Cancelling…' : 'Cancel invoice'}</Button></>}>
      <div className="flex flex-col gap-4 text-sm">
        <p>The invoice stays in your records with a <b>Cancelled</b> stamp and the reason below. Products on it go back into stock. The number is not reused.</p>
        {inv.paid > 0 && <p className="rounded-lg bg-amber-50 px-3 py-2 text-amber-800">{formatMoney(inv.paid, inv.currency)} was already paid. Refund or settle this with the customer separately.</p>}
        <Field label="Reason" htmlFor="cancel-reason" error={err}><Input id="cancel-reason" value={reason} onChange={e => { setReason(e.target.value); setErr('') }} placeholder="e.g. wrong customer, order cancelled" invalid={!!err} /></Field>
      </div>
    </Modal>
  )
}
