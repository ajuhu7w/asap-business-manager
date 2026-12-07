import { PackagePlus } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { DashboardMoney, Product } from './types'
import { Select } from './Field'
import { addDaysIso, formatDay, formatMoney, todayIso } from './money'
import { useNav, useStore } from './store'
import { Card, CardHeader, PageHeader, StatCard } from './Card'
import { Badge } from './Badge'
import { Button } from './Button'
import { ProductThumb } from './ProductThumb'
import { ReorderLink, RestockModal } from './ProductActions'
import { formatDateTime, formatNumber, formatSRD, productLevel } from './format'

export function DashboardPage() {
  const { products, recent, loadDashboard } = useStore()
  const { go } = useNav()
  const [restocking, setRestocking] = useState<Product | null>(null)
  const [range, setRange] = useState<RangeKey>('today')
  const [money, setMoney] = useState<DashboardMoney | null>(null)
  useEffect(() => {
    let cancelled = false
    const [from, to] = rangeDates(range)
    setMoney(null)
    loadDashboard(from, to).then(m => { if (!cancelled) setMoney(m) }).catch(() => { if (!cancelled) setMoney({ sales: 0, salesCount: 0, expenses: 0, debt: 0, overdueCount: 0, payments: [] }) })
    return () => { cancelled = true }
  }, [range, loadDashboard, recent])
  const label = RANGES.find(r => r.key === range)!.label.toLowerCase()

  const active = products.filter(p => p.status === 'active')
  const low = active.filter(p => productLevel(p) !== 'ok').sort((a, b) => a.stock - b.stock)

  return (
    <>
      <PageHeader title="Dashboard" description={new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
        actions={<div className="w-44"><label htmlFor="dash-range" className="sr-only">Period</label>
          <Select id="dash-range" value={range} onChange={e => setRange(e.target.value as RangeKey)}>{RANGES.map(r => <option key={r.key} value={r.key}>{r.label}</option>)}</Select></div>} />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard label={range === 'today' ? "Today's sales" : `Sales ${label}`} value={money ? formatSRD(money.sales) : '…'}
          note={money ? `${money.salesCount} ${money.salesCount === 1 ? 'invoice or receipt' : 'invoices and receipts'} · not the same as cash received` : undefined} />
        <StatCard label="Outstanding customer debt" value={money ? formatSRD(money.debt) : '…'} note="All open invoices, in SRD at their own rate" />
        <StatCard label={`Expenses ${label}`} value={money ? formatSRD(money.expenses) : '…'} />
        <StatCard label="Inventory value" value={formatSRD(active.filter(p => p.trackStock && p.stock > 0).reduce((s, p) => s + p.stock * p.costPrice, 0))} note={`${formatNumber(active.length)} products, at cost price`} />
        <StatCard label="Overdue invoices" value={money ? formatNumber(money.overdueCount) : '…'} tone={money?.overdueCount ? 'red' : undefined} />
        <StatCard label="Low-stock products" value={formatNumber(low.length)} tone={low.length ? 'red' : undefined} />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader title="Recent transactions" />
          {recent.length === 0 && <p className="px-5 py-8 text-center text-sm text-ink-muted">No transactions yet.</p>}
          <ul className="divide-y divide-line">
            {recent.map(t => (
              <li key={t.id} className="flex items-center gap-3 px-5 py-3 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{t.productName}</p>
                  <p className="truncate text-xs text-ink-muted">{t.reference}{t.customer ? ` · ${t.customer}` : ''} · {formatDateTime(t.date)}</p>
                </div>
                <Badge tone={t.type === 'sale' ? 'neutral' : t.type === 'restock' ? 'green' : 'amber'}>{t.type === 'sale' ? 'Sale' : t.type === 'restock' ? 'Restock' : 'Adjustment'}</Badge>
                <div className="w-28 text-right">
                  <p className="font-medium tabular-nums">{formatSRD(t.amount)}</p>
                  <p className="text-xs text-ink-muted">{t.change < 0 ? '−' : '+'}{formatNumber(t.quantity)} units</p>
                </div>
              </li>
            ))}
          </ul>
        </Card>

        <Card>
          <CardHeader title="Low-stock products" action={<Button size="sm" variant="ghost" onClick={() => go('inventory')}>View all</Button>} />
          {low.length === 0
            ? <p className="px-5 py-8 text-center text-sm text-ink-muted">All products are above their minimum stock.</p>
            : <ul className="divide-y divide-line">
                {low.map(p => (
                  <li key={p.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                    <ProductThumb product={p} size={36} />
                    <div className="min-w-[10rem] flex-1">
                      <p className="truncate text-sm font-medium">{p.name}</p>
                      <p className={p.stock <= 0 ? 'text-xs font-medium text-brand' : 'text-xs text-amber-700'}>
                        {p.stock <= 0 ? 'Out of stock' : `${formatNumber(p.stock)} left`} · min {formatNumber(p.minStock)}
                      </p>
                    </div>
                    <div className="ml-auto flex shrink-0 gap-2">
                      <ReorderLink product={p} size="sm" label="Order" />
                      <Button size="sm" icon={<PackagePlus size={15} />} onClick={() => setRestocking(p)}>Restock</Button>
                    </div>
                  </li>
                ))}
              </ul>}
        </Card>
      </div>
      <Card className="mt-6">
        <CardHeader title="Recent payments" action={<Button size="sm" variant="ghost" onClick={() => go('invoices')}>Invoices</Button>} />
        {!money ? <p className="px-5 py-6 text-sm text-ink-muted">Loading…</p> : money.payments.length === 0 ? <p className="px-5 py-8 text-center text-sm text-ink-muted">No payments yet.</p> : (
          <ul className="divide-y divide-line">
            {money.payments.map(p => (
              <li key={p.id} className="flex items-center gap-3 px-5 py-3 text-sm">
                <div className="min-w-0 flex-1"><p className="truncate font-medium">{p.customer || 'Customer'}</p><p className="text-xs text-ink-muted">{p.number} · {formatDay(p.date)}</p></div>
                <span className="font-medium tabular-nums">{formatMoney(p.amount, p.currency)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <RestockModal product={restocking} onClose={() => setRestocking(null)} />
    </>
  )
}

type RangeKey = 'today' | 'week' | 'month' | 'd30' | 'year'
const RANGES: { key: RangeKey; label: string }[] = [
  { key: 'today', label: 'Today' }, { key: 'week', label: 'This week' }, { key: 'month', label: 'This month' },
  { key: 'd30', label: 'Last 30 days' }, { key: 'year', label: 'This year' },
]
function rangeDates(r: RangeKey): [string, string] {
  const t = todayIso()
  const d = new Date(t + 'T12:00:00')
  if (r === 'today') return [t, t]
  if (r === 'week') return [addDaysIso(t, -((d.getDay() + 6) % 7)), t]
  if (r === 'month') return [t.slice(0, 8) + '01', t]
  if (r === 'd30') return [addDaysIso(t, -29), t]
  return [t.slice(0, 4) + '-01-01', t]
}
