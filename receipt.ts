import type { Business, PayMethod, SaleResult } from './types'

const T = {
  nl: { receipt: 'Bon', subtotal: 'Subtotaal', discount: 'Korting', vat: 'BTW', total: 'Totaal', paid: 'Betaald', customer: 'Klant', thanks: 'Bedankt voor uw aankoop!',
    method: { cash: 'Contant', card: 'Pin / kaart', bank: 'Bankoverschrijving', other: 'Anders' } },
  en: { receipt: 'Receipt', subtotal: 'Subtotal', discount: 'Discount', vat: 'VAT', total: 'Total', paid: 'Paid', customer: 'Customer', thanks: 'Thank you for your purchase!',
    method: { cash: 'Cash', card: 'Card', bank: 'Bank transfer', other: 'Other' } },
}

export const METHOD_LABELS: Record<PayMethod, string> = T.en.method

const money = (n: number, lang: 'nl' | 'en') =>
  'SRD ' + new Intl.NumberFormat(lang === 'nl' ? 'nl-NL' : 'en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n)

const qty = (n: number) => (Number.isInteger(n) ? String(n) : String(n).replace('.', ','))

/** Plain-text receipt for WhatsApp. *bold* uses WhatsApp formatting. */
export function receiptText(sale: SaleResult, business: Business): string {
  const L = business.language
  const t = T[L]
  const when = new Date(sale.date).toLocaleString(L === 'nl' ? 'nl-NL' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  const out: string[] = [`*${business.name}*`, `${t.receipt} ${sale.number}`, when]
  const walkIn = /^(losse klant|walk-in customer)$/i.test(sale.customerName)
  if (sale.customerName && !walkIn) out.push(`${t.customer}: ${sale.customerName}`)
  out.push('')
  for (const l of sale.lines) out.push(`${qty(l.qty)} x ${l.name}`, `    ${money(l.qty * l.unitPrice, L)}`)
  out.push('')
  if (sale.discount > 0 || sale.taxAmount > 0) out.push(`${t.subtotal}: ${money(sale.subtotal, L)}`)
  if (sale.discount > 0) out.push(`${t.discount}: -${money(sale.discount, L)}`)
  if (sale.taxAmount > 0) out.push(`${t.vat} ${sale.taxRate}%: ${money(sale.taxAmount, L)}`)
  out.push(`*${t.total}: ${money(sale.total, L)}*`, `${t.paid}: ${t.method[sale.method]}`, '')
  out.push(business.footer || t.thanks)
  const contact = [business.phone, business.address].filter(Boolean).join(' · ')
  if (contact) out.push(contact)
  return out.join('\n')
}

/** Turns a typed phone number into the digits WhatsApp needs. 7-digit numbers are treated as Suriname (+597). */
export function whatsappNumber(raw: string): string | null {
  let d = raw.replace(/\D/g, '')
  if (d.startsWith('00')) d = d.slice(2)
  if (d.length === 7) d = '597' + d
  else if (d.length === 8 && d.startsWith('0')) d = '597' + d.slice(1)
  return d.length >= 10 && d.length <= 15 ? d : null
}

export const whatsappLink = (number: string, text: string) =>
  `https://wa.me/${number}?text=${encodeURIComponent(text)}`
