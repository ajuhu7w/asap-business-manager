import { useEffect, useState } from 'react'
import { History } from 'lucide-react'
import type { Currency } from './types'
import { errorText, useStore, useToast } from './store'
import { Button } from './Button'
import { Card, PageHeader } from './Card'
import { Field, MoneyInput, Select } from './Field'
import { Badge } from './Badge'

const fmtDate = (iso: string) => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })

export function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" description="Business-wide settings. Changes apply to ASAP Invoicing too." />
      <CurrencySection />
    </>
  )
}

function CurrencySection() {
  const { currency, saveCurrency } = useStore()
  const notify = useToast()
  const [def, setDef] = useState<Currency>('SRD')
  const [usd, setUsd] = useState('')
  const [eur, setEur] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!currency) return
    setDef(currency.defaultCurrency)
    setUsd(currency.usd != null ? String(currency.usd) : '')
    setEur(currency.eur != null ? String(currency.eur) : '')
  }, [currency])

  if (!currency) return null
  const dirty = def !== currency.defaultCurrency || usd !== (currency.usd != null ? String(currency.usd) : '') || eur !== (currency.eur != null ? String(currency.eur) : '')

  const save = async (e?: React.FormEvent) => {
    e?.preventDefault()
    if (busy) return
    const errs: Record<string, string> = {}
    const u = usd === '' ? null : Number(usd)
    const r = eur === '' ? null : Number(eur)
    if (u !== null && !(u > 0)) errs.usd = 'Enter a rate above 0, or leave it empty.'
    if (r !== null && !(r > 0)) errs.eur = 'Enter a rate above 0, or leave it empty.'
    if (def === 'USD' && u === null) errs.usd = 'Set a USD rate to use USD as default.'
    if (def === 'EUR' && r === null) errs.eur = 'Set a EUR rate to use EUR as default.'
    setErrors(errs)
    if (Object.keys(errs).length) return
    setBusy(true)
    try {
      await saveCurrency({ defaultCurrency: def, usd: u, eur: r })
      notify('Currency settings saved')
    } catch (err) {
      notify(/NOT_ALLOWED|permission|security/i.test(String(err)) ? 'Only the business owner can change exchange rates.' : errorText(err), 'error')
    } finally { setBusy(false) }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <Card className="p-5">
        <h2 className="text-base font-semibold">Currencies and exchange rates</h2>
        <p className="mt-1 text-sm text-ink-muted">
          Every invoice and payment keeps the rate that was used on that day. Changing the rate here only affects new invoices and payments.
        </p>
        <form onSubmit={save} className="mt-5 flex flex-col gap-4">
          <Field label="Default currency" htmlFor="cur-default" hint="Used for new invoices unless you pick another.">
            <Select id="cur-default" value={def} onChange={e => { setDef(e.target.value as Currency); setErrors({}) }}>
              <option value="SRD">SRD – Surinamese dollar</option>
              <option value="USD">USD – US dollar</option>
              <option value="EUR">EUR – Euro</option>
            </Select>
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="1 USD =" htmlFor="cur-usd" error={errors.usd}>
              <MoneyInput id="cur-usd" value={usd} onChange={e => { setUsd(e.target.value); setErrors({}) }} placeholder="e.g. 37.50" invalid={!!errors.usd} />
            </Field>
            <Field label="1 EUR =" htmlFor="cur-eur" error={errors.eur}>
              <MoneyInput id="cur-eur" value={eur} onChange={e => { setEur(e.target.value); setErrors({}) }} placeholder="e.g. 40.25" invalid={!!errors.eur} />
            </Field>
          </div>
          <p className="text-sm text-ink-muted">
            Last changed: <b className="text-ink">{currency.updatedAt ? fmtDate(currency.updatedAt) : 'never'}</b>
          </p>
          <div><Button type="submit" variant="primary" disabled={busy || !dirty}>{busy ? 'Saving…' : 'Save rates'}</Button></div>
        </form>
      </Card>

      <Card className="p-5">
        <h2 className="flex items-center gap-2 text-base font-semibold"><History size={17} className="text-ink-muted" /> Rate history</h2>
        {!currency.historyAvailable ? (
          <p className="mt-2 text-sm text-ink-muted">The history starts once the database update for this version is applied.</p>
        ) : currency.history.length === 0 ? (
          <p className="mt-2 text-sm text-ink-muted">No rates saved yet.</p>
        ) : (
          <ul className="mt-3 divide-y divide-line rounded-lg border border-line">
            {currency.history.map(h => (
              <li key={h.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                <span className="min-w-0">
                  <span className="block font-medium">1 {h.currency} = SRD {h.rate.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}</span>
                  <span className="block text-xs text-ink-muted">{fmtDate(h.date)}{h.by ? ` · ${h.by}` : ''}</span>
                </span>
                <Badge>{h.currency}</Badge>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}
