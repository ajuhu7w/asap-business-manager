import { PackagePlus } from 'lucide-react'
import { useState } from 'react'
import type { Product } from '../types'
import { useNav, useStore } from '../store'
import { Card, CardHeader, PageHeader, StatCard } from '../components/ui/Card'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { ProductThumb } from '../components/ProductThumb'
import { ReorderLink, RestockModal } from '../components/inventory/ProductActions'
import { formatDateTime, formatNumber, formatSRD, productLevel } from '../lib/format'

export function DashboardPage() {
  const { products, recent, todaySales } = useStore()
  const { go } = useNav()
  const [restocking, setRestocking] = useState<Product | null>(null)

  const active = products.filter(p => p.status === 'active')
  const low = active.filter(p => productLevel(p) !== 'ok').sort((a, b) => a.stock - b.stock)

  return (
    <>
      <PageHeader title="Dashboard" description={new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total products" value={formatNumber(active.length)} />
        <StatCard label="Total inventory value" value={formatSRD(active.filter(p => p.trackStock && p.stock > 0).reduce((s, p) => s + p.stock * p.costPrice, 0))} note="At cost price" />
        <StatCard label="Low-stock products" value={formatNumber(low.length)} tone={low.length ? 'red' : undefined} />
        <StatCard label="Today's sales" value={formatSRD(todaySales.amount)} note={`${todaySales.count} ${todaySales.count === 1 ? 'sale' : 'sales'}`} />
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
      <RestockModal product={restocking} onClose={() => setRestocking(null)} />
    </>
  )
}
