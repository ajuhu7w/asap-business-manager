import type { Business, Customer, InvoiceDetail } from './types'
import { formatDay, outstanding } from './money'

const T = {
  nl: { invoice: 'FACTUUR', number: 'Factuurnummer', date: 'Factuurdatum', due: 'Vervaldatum', to: 'Factuur aan', attn: 't.a.v.',
    desc: 'Omschrijving', qty: 'Aantal', price: 'Prijs', amount: 'Bedrag', subtotal: 'Subtotaal', discount: 'Korting', vat: 'BTW', total: 'Totaal',
    paid: 'Betaald', open: 'Openstaand', notes: 'Opmerkingen', pay: 'Betaalgegevens', payRef: 'Vermeld bij betaling', rate: 'Wisselkoers',
    paidStamp: 'BETAALD', voidStamp: 'GEANNULEERD', kkf: 'KKF', vatNo: 'BTW-nr', thanks: 'Bedankt voor uw vertrouwen.' },
  en: { invoice: 'INVOICE', number: 'Invoice number', date: 'Invoice date', due: 'Due date', to: 'Bill to', attn: 'Attn.',
    desc: 'Description', qty: 'Qty', price: 'Price', amount: 'Amount', subtotal: 'Subtotal', discount: 'Discount', vat: 'VAT', total: 'Total',
    paid: 'Paid', open: 'Outstanding', notes: 'Notes', pay: 'Payment details', payRef: 'Please mention', rate: 'Exchange rate',
    paidStamp: 'PAID', voidStamp: 'CANCELLED', kkf: 'KKF', vatNo: 'VAT no.', thanks: 'Thank you for your business.' },
}

export const invoiceText = (lang: 'nl' | 'en') => T[lang]

const money = (n: number, cur: string, lang: 'nl' | 'en') =>
  `${cur} ${new Intl.NumberFormat(lang === 'nl' ? 'nl-NL' : 'en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n)}`

export const invoiceFileName = (inv: InvoiceDetail) => `${inv.number}.pdf`

/** Builds the invoice as a real A4 PDF (loaded only when needed, so the app stays fast). */
export async function buildInvoicePdf(inv: InvoiceDetail, biz: Business, customer?: Customer): Promise<Blob> {
  const { jsPDF } = await import('jspdf')
  const L = inv.language
  const t = T[L]
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const W = 210, M = 18
  const red: [number, number, number] = [220, 38, 38]
  const ink: [number, number, number] = [23, 23, 23]
  const grey: [number, number, number] = [115, 115, 115]
  let y = M

  // header: logo or name, business details on the right
  let logoDone = false
  if (biz.logo && biz.logo.startsWith('data:image')) {
    try {
      const fmt = biz.logo.includes('image/png') ? 'PNG' : 'JPEG'
      const props = doc.getImageProperties(biz.logo)
      const h = 18, w = Math.min(60, (props.width / props.height) * h)
      doc.addImage(biz.logo, fmt, M, y, w, h)
      logoDone = true
    } catch { /* fall back to the name */ }
  }
  if (!logoDone) {
    doc.setFont('helvetica', 'bold'); doc.setFontSize(18); doc.setTextColor(...ink)
    doc.text(biz.name, M, y + 7)
  }
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(...grey)
  const info = [biz.name, biz.address, biz.phone, biz.email, biz.kkf && `${t.kkf} ${biz.kkf}`, biz.vatNumber && `${t.vatNo} ${biz.vatNumber}`].filter(Boolean) as string[]
  info.forEach((line, i) => doc.text(line, W - M, y + 3 + i * 4, { align: 'right' }))
  y += Math.max(24, info.length * 4 + 6)

  doc.setDrawColor(229, 231, 235); doc.line(M, y, W - M, y); y += 9

  // title + meta
  doc.setFont('helvetica', 'bold'); doc.setFontSize(20); doc.setTextColor(...red)
  doc.text(t.invoice, M, y + 2)
  doc.setFontSize(9); doc.setTextColor(...ink)
  const meta: [string, string][] = [[t.number, inv.number], [t.date, formatDay(inv.issueDate, L)], [t.due, formatDay(inv.dueDate, L)]]
  if (inv.currency !== 'SRD' && inv.fxRate) meta.push([t.rate, `1 ${inv.currency} = SRD ${inv.fxRate}`])
  meta.forEach(([k, v], i) => {
    doc.setFont('helvetica', 'normal'); doc.setTextColor(...grey); doc.text(k, W - M - 45, y - 2 + i * 5)
    doc.setFont('helvetica', 'bold'); doc.setTextColor(...ink); doc.text(v, W - M, y - 2 + i * 5, { align: 'right' })
  })
  y += 14

  // bill to
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(...grey); doc.text(t.to, M, y)
  y += 5
  doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.setTextColor(...ink); doc.text(inv.customerName, M, y)
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9)
  const to = [inv.customerAddress, inv.contactName && `${t.attn} ${inv.contactName}`, inv.contactPhone,
    customer?.registrationNo && `${t.kkf} ${customer.registrationNo}`, customer?.taxId && `${t.vatNo} ${customer.taxId}`].filter(Boolean) as string[]
  to.forEach((line, i) => doc.text(line, M, y + 5 + i * 4.5))
  y += 8 + to.length * 4.5 + 4

  // items table
  const cols = { desc: M, qty: 128, price: 160, amount: W - M }
  const head = () => {
    doc.setFillColor(245, 246, 248); doc.rect(M, y - 4.5, W - 2 * M, 7, 'F')
    doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); doc.setTextColor(...grey)
    doc.text(t.desc, cols.desc + 2, y); doc.text(t.qty, cols.qty, y, { align: 'right' })
    doc.text(t.price, cols.price, y, { align: 'right' }); doc.text(t.amount, cols.amount - 2, y, { align: 'right' })
    y += 7
  }
  head()
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(...ink)
  for (const l of inv.lines) {
    const wrapped = doc.splitTextToSize(l.description, cols.qty - cols.desc - 18) as string[]
    if (y + wrapped.length * 4.5 > 255) { doc.addPage(); y = M + 6; head(); doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(...ink) }
    doc.text(wrapped, cols.desc + 2, y)
    doc.text(String(l.qty).replace('.', L === 'nl' ? ',' : '.'), cols.qty, y, { align: 'right' })
    doc.text(money(l.unitPrice, inv.currency, L), cols.price, y, { align: 'right' })
    doc.text(money(l.lineTotal, inv.currency, L), cols.amount - 2, y, { align: 'right' })
    y += wrapped.length * 4.5 + 2.5
    doc.setDrawColor(229, 231, 235); doc.line(M, y - 3, W - M, y - 3)
  }
  y += 3

  // totals
  if (y > 230) { doc.addPage(); y = M + 6 }
  const tot = (k: string, v: string, bold = false) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(bold ? 11 : 9); doc.setTextColor(...(bold ? ink : grey))
    doc.text(k, 140, y, { align: 'right' }); doc.setTextColor(...ink); doc.text(v, W - M - 2, y, { align: 'right' }); y += bold ? 7 : 5
  }
  tot(t.subtotal, money(inv.subtotal, inv.currency, L))
  if (inv.discount > 0) tot(t.discount, `- ${money(inv.discount, inv.currency, L)}`)
  if (inv.taxAmount > 0) tot(`${t.vat} ${inv.taxRate}%`, money(inv.taxAmount, inv.currency, L))
  tot(t.total, money(inv.total, inv.currency, L), true)
  if (inv.paid > 0 && inv.status !== 'void') {
    tot(t.paid, `- ${money(inv.paid, inv.currency, L)}`)
    tot(t.open, money(outstanding(inv), inv.currency, L), true)
  }

  // stamp
  if (inv.status === 'paid' || inv.status === 'void') {
    const label = inv.status === 'paid' ? t.paidStamp : t.voidStamp
    doc.saveGraphicsState()
    doc.setTextColor(...(inv.status === 'paid' ? [22, 163, 74] as [number, number, number] : red))
    doc.setDrawColor(...(inv.status === 'paid' ? [22, 163, 74] as [number, number, number] : red)); doc.setLineWidth(1)
    doc.setFont('helvetica', 'bold'); doc.setFontSize(26)
    const tw = doc.getTextWidth(label)
    doc.rect(M + 4, y - 16, tw + 10, 14)
    doc.text(label, M + 9, y - 5.5)
    doc.restoreGraphicsState()
  }
  y += 6

  // notes + payment details
  doc.setFontSize(9)
  if (inv.notes) {
    doc.setFont('helvetica', 'bold'); doc.setTextColor(...ink); doc.text(t.notes, M, y); y += 4.5
    doc.setFont('helvetica', 'normal'); doc.setTextColor(...grey)
    const n = doc.splitTextToSize(inv.notes, W - 2 * M) as string[]; doc.text(n, M, y); y += n.length * 4.5 + 3
  }
  if (biz.bankDetails && inv.status === 'unpaid') {
    doc.setFont('helvetica', 'bold'); doc.setTextColor(...ink); doc.text(t.pay, M, y); y += 4.5
    doc.setFont('helvetica', 'normal'); doc.setTextColor(...grey)
    const b = doc.splitTextToSize(`${biz.bankDetails}\n${t.payRef}: ${inv.number}`, W - 2 * M) as string[]; doc.text(b, M, y); y += b.length * 4.5
  }

  // footer
  doc.setFontSize(8.5); doc.setTextColor(...grey)
  doc.text(biz.footer || t.thanks, W / 2, 285, { align: 'center' })
  return doc.output('blob')
}

/** Short message for WhatsApp / email. */
export function invoiceMessage(inv: InvoiceDetail, biz: Business): string {
  const L = inv.language
  const open = outstanding(inv)
  const nl = L === 'nl'
  const lines: (string | false)[] = [
    `${nl ? 'Beste' : 'Dear'} ${inv.contactName || inv.customerName},`, '',
    nl ? `Hierbij factuur *${inv.number}* van ${biz.name}.` : `Please find invoice *${inv.number}* from ${biz.name}.`,
    `${nl ? 'Bedrag' : 'Amount'}: ${money(inv.total, inv.currency, L)}`,
    inv.paid > 0 && open > 0 && `${nl ? 'Nog te betalen' : 'Still to pay'}: ${money(open, inv.currency, L)}`,
    !!inv.dueDate && `${nl ? 'Vervaldatum' : 'Due date'}: ${formatDay(inv.dueDate, L)}`,
    !!biz.bankDetails && '', !!biz.bankDetails && `${nl ? 'Betaalgegevens' : 'Payment details'}: ${biz.bankDetails}`,
    !!biz.bankDetails && `${nl ? 'Vermeld' : 'Reference'}: ${inv.number}`,
    '', nl ? 'Met vriendelijke groet,' : 'Kind regards,', biz.name,
  ]
  return lines.filter((x): x is string => x !== false).join('\n')
}
