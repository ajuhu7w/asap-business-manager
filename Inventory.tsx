import { useEffect, useMemo, useState } from 'react'
import { Archive, ArchiveRestore, ArrowDownWideNarrow, ArrowUpNarrowWide, Eye, PackagePlus, PackageSearch, Pencil, Plus, Search } from 'lucide-react'
import type { Product } from './types'
import { errorText, useNav, useStore, useToast } from './store'
import { Button, IconButton } from './Button'
import { Card, EmptyState, PageHeader } from './Card'
import { Select } from './Field'
import { ProductThumb } from './ProductThumb'
import { ArchiveModal, DeleteProductModal, ProductDetails, RemoveStockModal, RestockModal, StockBadge } from './ProductActions'
import { cn, formatNumber, formatSRD, productLevel } from './format'

type SortKey = 'name' | 'sku' | 'category' | 'price' | 'stock' | 'created'
const SORTS: { key: SortKey; label: string }[] = [
  { key: 'name', label: 'Name' },
  { key: 'sku', label: 'SKU' },
  { key: 'category', label: 'Category' },
  { key: 'price', label: 'Selling price' },
  { key: 'stock', label: 'Quantity' },
  { key: 'created', label: 'Date added' },
]
const text = (a: string, b: string) => (a || '\uffff').localeCompare(b || '\uffff', undefined, { numeric: true, sensitivity: 'base' })

export function InventoryPage() {
  const { products, categories, setStatus } = useStore()
  const { go, search: globalSearch } = useNav()
  const notify = useToast()
  const [search, setSearch] = useState(globalSearch)
  const [category, setCategory] = useState('all')
  const [sort, setSort] = useState<SortKey>('name')
  const [dir, setDir] = useState<'asc' | 'desc'>('asc')
  const [removing, setRemoving] = useState<Product | null>(null)
  const [deleting, setDeleting] = useState<Product | null>(null)
  const [view, setView] = useState<'active' | 'archived'>('active')
  const [detailsId, setDetailsId] = useState<string | null>(null)
  const [restocking, setRestocking] = useState<Product | null>(null)
  const [archiving, setArchiving] = useState<Product | null>(null)

  useEffect(() => { setSearch(globalSearch) }, [globalSearch])

  const active = products.filter(p => p.status === 'active')
  const tracked = active.filter(p => p.trackStock && p.stock > 0)
  const summary = {
    count: active.length,
    units: tracked.reduce((s, p) => s + p.stock, 0),
    value: tracked.reduce((s, p) => s + p.stock * p.costPrice, 0),
    low: active.filter(p => productLevel(p) !== 'ok').length,
  }
  const restore = (p: Product) => setStatus(p.id, 'active').then(() => notify(`${p.name} restored`), err => notify(errorText(err), 'error'))
  const archivedCount = products.length - active.length

  const list = useMemo(() => {
    const q = search.trim().toLowerCase()
    const rows = products.filter(p =>
      p.status === view &&
      (category === 'all' || p.category === category) &&
      (!q || [p.name, p.sku, p.category, p.description].some(v => v.toLowerCase().includes(q))))
    const by: Record<SortKey, (a: Product, b: Product) => number> = {
      name: (a, b) => text(a.name, b.name),
      sku: (a, b) => text(a.sku, b.sku),
      category: (a, b) => text(a.category, b.category) || text(a.name, b.name),
      price: (a, b) => a.sellingPrice - b.sellingPrice,
      stock: (a, b) => a.stock - b.stock,
      created: (a, b) => a.createdAt.localeCompare(b.createdAt),
    }
    const sign = dir === 'asc' ? 1 : -1
    return [...rows].sort((a, b) => sign * by[sort](a, b))
  }, [products, view, category, search, sort, dir])

  const details = products.find(p => p.id === detailsId) ?? null
  const usedCategories = categories.filter(c => products.some(p => p.category === c))
  const filtered = search || category !== 'all'

  return (
    <>
      <PageHeader title="Inventory" description="Your products, prices and stock levels."
        actions={<Button variant="primary" icon={<Plus size={16} />} onClick={() => go('product-new')}>Add Product</Button>} />

      <div className="mb-4 grid grid-cols-2 overflow-hidden rounded-lg border border-line bg-white md:grid-cols-4">
        {[
          ['Products', formatNumber(summary.count)],
          ['Units in stock', formatNumber(summary.units)],
          ['Inventory value', formatSRD(summary.value)],
          ['Low or out of stock', formatNumber(summary.low)],
        ].map(([label, value], i) => (
          <div key={label} className={cn('px-4 py-3', i % 2 === 1 && 'border-l border-line', i >= 2 && 'border-t border-line md:border-t-0', i === 2 && 'md:border-l')}>
            <p className="text-xs text-ink-muted">{label}</p>
            <p className={cn('mt-0.5 text-base font-semibold', i === 3 && summary.low > 0 && 'text-brand')}>{value}</p>
          </div>
        ))}
      </div>

      <Card>
        <div className="flex flex-col gap-3 border-b border-line p-4 md:flex-row md:items-center">
          <div className="relative flex-1">
            <label htmlFor="inv-search" className="sr-only">Search products</label>
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" aria-hidden />
            <input id="inv-search" type="search" value={search} onChange={e => setSearch(e.target.value)}
              placeholder="Search by name, SKU, category or description"
              className="h-10 w-full rounded-lg border border-line bg-white pl-9 pr-3 text-[15px] placeholder:text-ink-muted/70 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15" />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:flex">
            <div>
              <label htmlFor="inv-cat" className="sr-only">Category</label>
              <Select id="inv-cat" value={category} onChange={e => setCategory(e.target.value)} className="md:w-48">
                <option value="all">All categories</option>
                {usedCategories.map(c => <option key={c} value={c}>{c}</option>)}
              </Select>
            </div>
            <div>
              <label htmlFor="inv-sort" className="sr-only">Sort</label>
              <div className="flex gap-2">
                <Select id="inv-sort" value={sort} onChange={e => setSort(e.target.value as SortKey)} className="min-w-0 flex-1 md:w-44 md:flex-none">
                  {SORTS.map(s => <option key={s.key} value={s.key}>Sort: {s.label}</option>)}
                </Select>
                <IconButton label={dir === 'asc' ? 'Ascending (click for descending)' : 'Descending (click for ascending)'}
                  className="h-10 w-10 shrink-0 border border-line bg-white" onClick={() => setDir(d => (d === 'asc' ? 'desc' : 'asc'))}>
                  {dir === 'asc' ? <ArrowUpNarrowWide size={17} /> : <ArrowDownWideNarrow size={17} />}
                </IconButton>
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 px-4 pt-3">
          <div role="tablist" aria-label="Product status" className="inline-flex rounded-lg bg-canvas p-1 text-sm">
            {(['active', 'archived'] as const).map(v => (
              <button key={v} role="tab" aria-selected={view === v} type="button" onClick={() => setView(v)}
                className={cn('rounded-md px-3 py-1.5 font-medium transition-colors', view === v ? 'bg-white text-ink shadow-sm' : 'text-ink-muted hover:text-ink')}>
                {v === 'active' ? `Active (${active.length})` : `Archived (${archivedCount})`}
              </button>
            ))}
          </div>
          <p className="text-sm text-ink-muted">{list.length} {list.length === 1 ? 'product' : 'products'}</p>
        </div>

        {list.length === 0 ? (
          <EmptyState icon={<PackageSearch size={20} />}
            title={filtered ? 'No products match' : view === 'archived' ? 'No archived products' : 'No products yet'}
            description={filtered ? 'Try another search or category.' : view === 'archived' ? 'Products you archive will show up here.' : 'Add your first product to start tracking stock.'}
            action={filtered
              ? <Button onClick={() => { setSearch(''); setCategory('all') }}>Clear filters</Button>
              : view === 'active' ? <Button variant="primary" icon={<Plus size={16} />} onClick={() => go('product-new')}>Add Product</Button> : undefined} />
        ) : (
          <>
            {/* table: tablet and up */}
            <div className="hidden overflow-x-auto px-2 pb-2 pt-2 md:block">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs font-medium text-ink-muted">
                    <th className="w-14 px-3 py-2"><span className="sr-only">Image</span></th>
                    <th className="px-3 py-2 font-medium">Product name</th>
                    <th className="px-3 py-2 font-medium">SKU</th>
                    <th className="px-3 py-2 font-medium">Category</th>
                    <th className="px-3 py-2 text-right font-medium">Selling price</th>
                    <th className="px-3 py-2 text-right font-medium">Stock</th>
                    <th className="px-3 py-2 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {list.map(p => (
                    <tr key={p.id} className="border-t border-line hover:bg-canvas/60">
                      <td className="px-3 py-2.5"><ProductThumb product={p} size={40} /></td>
                      <td className="max-w-[280px] px-3 py-2.5">
                        <button type="button" onClick={() => setDetailsId(p.id)} className="block max-w-full truncate text-left font-medium text-ink hover:text-brand">{p.name}</button>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-ink-muted">{p.sku}</td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-ink-muted">{p.category}</td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right">{formatSRD(p.sellingPrice)}</td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right">
                        <span className="inline-flex items-center gap-2"><StockBadge product={p} /><span className="w-10 font-medium tabular-nums">{p.trackStock ? formatNumber(p.stock) : '—'}</span></span>
                      </td>
                      <td className="whitespace-nowrap px-3 py-1.5 text-right">
                        <div className="inline-flex">
                          <IconButton label={`View ${p.name}`} onClick={() => setDetailsId(p.id)}><Eye size={17} /></IconButton>
                          <IconButton label={`Edit ${p.name}`} onClick={() => go('product-edit', { editingId: p.id })}><Pencil size={17} /></IconButton>
                          {p.status === 'active' ? (
                            <>
                              {p.trackStock
                                ? <IconButton label={`Restock ${p.name}`} onClick={() => setRestocking(p)}><PackagePlus size={17} /></IconButton>
                                : <span className="inline-block w-9" aria-hidden />}
                              <IconButton label={`Archive ${p.name}`} tone="danger" onClick={() => setArchiving(p)}><Archive size={17} /></IconButton>
                            </>
                          ) : (
                            <IconButton label={`Restore ${p.name}`} onClick={() => restore(p)}><ArchiveRestore size={17} /></IconButton>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* list: phones */}
            <ul className="divide-y divide-line px-1 pb-1 pt-2 md:hidden">
              {list.map(p => (
                <li key={p.id} className="flex items-center gap-3 px-3 py-3">
                  <button type="button" onClick={() => setDetailsId(p.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                    <ProductThumb product={p} size={44} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{p.name}</span>
                      <span className="block truncate text-xs text-ink-muted">{p.sku} · {p.category}</span>
                      <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                        <span className="whitespace-nowrap">{formatSRD(p.sellingPrice)}</span>
                        <span className="text-ink-muted">·</span>
                        <span className="whitespace-nowrap font-medium">{p.trackStock ? `${formatNumber(p.stock)} in stock` : 'Service'}</span>
                        <StockBadge product={p} />
                      </span>
                    </span>
                  </button>
                  {p.status === 'active' && p.trackStock && (
                    <IconButton label={`Restock ${p.name}`} onClick={() => setRestocking(p)} className="border border-line"><PackagePlus size={17} /></IconButton>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>

      <ProductDetails product={details} onClose={() => setDetailsId(null)}
        onRestock={p => setRestocking(p)} onArchive={p => setArchiving(p)} onRemoveStock={setRemoving} onDelete={setDeleting} />
      <RestockModal product={restocking} onClose={() => setRestocking(null)} />
      <RemoveStockModal product={removing} onClose={() => setRemoving(null)} />
      <DeleteProductModal product={deleting} onClose={() => setDeleting(null)} onDone={() => setDetailsId(null)} />
      <ArchiveModal product={archiving} onClose={() => { if (archiving && detailsId === archiving.id) setDetailsId(null); setArchiving(null) }} />
    </>
  )
}
