import { useEffect, useState } from 'react'
import { Archive, ArchiveRestore, ExternalLink, PackageMinus, Pencil, PackagePlus, Store, Trash2 } from 'lucide-react'
import type { Product, Transaction } from './types'
import { errorText, useNav, useStore, useToast } from './store'
import { Modal } from './Modal'
import { Button } from './Button'
import { Field, Input, Select } from './Field'
import { ProductThumb } from './ProductThumb'
import { Badge } from './Badge'
import { formatDateTime, formatNumber, formatSRD, productLevel } from './format'

export function StockBadge({ product }: { product: Product }) {
  const level = productLevel(product)
  if (level === 'out') return <Badge tone="red">Out of stock</Badge>
  if (level === 'low') return <Badge tone="amber">Low stock</Badge>
  return null
}

export function ReorderLink({ product, size = 'md', label = 'Order again' }: { product: Product; size?: 'sm' | 'md'; label?: string }) {
  if (!product.supplierUrl) return null
  return (
    <a href={product.supplierUrl} target="_blank" rel="noopener noreferrer"
      className={`inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-line bg-white font-medium text-ink hover:bg-canvas ${size === 'sm' ? 'h-9 px-3 text-sm' : 'h-10 px-4 text-sm'}`}>
      <ExternalLink size={15} aria-hidden /> {label}
      <span className="sr-only"> (opens supplier website)</span>
    </a>
  )
}

export function RestockModal({ product, onClose }: { product: Product | null; onClose: () => void }) {
  const { restock } = useStore()
  const notify = useToast()
  const [qty, setQty] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const close = () => { setQty(''); setNote(''); setError(''); onClose() }
  const save = async (e?: React.FormEvent) => {
    e?.preventDefault()
    const n = Number(qty)
    if (!product || busy) return
    if (!Number.isFinite(n) || n <= 0) { setError('Enter a quantity above 0.'); return }
    setBusy(true)
    try {
      await restock(product.id, n, note.trim())
      notify(`Added ${formatNumber(n)} to ${product.name}`)
      close()
    } catch (err) { notify(errorText(err), 'error') } finally { setBusy(false) }
  }

  return (
    <Modal open={!!product} title="Restock product" onClose={close}
      footer={<><Button onClick={close}>Cancel</Button><Button variant="primary" disabled={busy} onClick={() => save()}>{busy ? 'Saving…' : 'Add stock'}</Button></>}>
      {product && (
        <form onSubmit={save} className="flex flex-col gap-4">
          <div className="flex items-center gap-3 rounded-lg bg-canvas p-3">
            <ProductThumb product={product} size={40} />
            <div className="min-w-0">
              <p className="truncate font-medium">{product.name}</p>
              <p className="text-sm text-ink-muted">Current stock: <b className="text-ink">{formatNumber(product.stock)}</b></p>
            </div>
          </div>
          {product.supplierUrl ? (
            <div className="rounded-lg border border-line p-3">
              <p className="flex items-center gap-2 text-sm font-medium"><Store size={16} className="text-ink-muted" aria-hidden />{product.supplierName || 'Supplier'}</p>
              <p className="mt-1 text-xs text-ink-muted">Step 1: place your order with the supplier. Step 2: when it arrives, enter the quantity below.</p>
              <div className="mt-3"><ReorderLink product={product} label="Open supplier to order" /></div>
            </div>
          ) : (
            <p className="text-xs text-ink-muted">Tip: add a supplier link to this product (Edit) to reorder with one click.</p>
          )}
          <Field label="Quantity received" htmlFor="restock-qty" error={error}
            hint={qty && Number(qty) > 0 ? `New stock will be ${formatNumber(product.stock + Number(qty))}` : undefined}>
            <Input id="restock-qty" type="number" inputMode="numeric" min="1" value={qty} invalid={!!error}
              onChange={e => { setQty(e.target.value); setError('') }} />
          </Field>
          <Field label="Note (optional)" htmlFor="restock-note" hint="For example the supplier or delivery number.">
            <Input id="restock-note" value={note} onChange={e => setNote(e.target.value)} />
          </Field>
          <button type="submit" hidden />
        </form>
      )}
    </Modal>
  )
}

export function ArchiveModal({ product, onClose }: { product: Product | null; onClose: () => void }) {
  const { setStatus } = useStore()
  const notify = useToast()
  const archive = async () => {
    if (!product) return
    onClose()
    try { await setStatus(product.id, 'archived'); notify(`${product.name} archived`) } catch (err) { notify(errorText(err), 'error') }
  }
  return (
    <Modal open={!!product} title="Archive product" onClose={onClose}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={archive}>Archive</Button></>}>
      {product && (
        <p className="text-sm leading-relaxed text-ink">
          <b>{product.name}</b> will be hidden from your inventory list and from new sales. Its history is kept, and you can restore it any time from the <b>Archived</b> view.
        </p>
      )}
    </Modal>
  )
}

const REMOVE_REASONS = ['Damaged', 'Expired', 'Lost or stolen', 'Used by the business', 'Returned to supplier', 'Stock count correction', 'Other']

export function RemoveStockModal({ product, onClose }: { product: Product | null; onClose: () => void }) {
  const { removeStock } = useStore()
  const notify = useToast()
  const [qty, setQty] = useState('')
  const [reason, setReason] = useState(REMOVE_REASONS[0])
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const close = () => { setQty(''); setReason(REMOVE_REASONS[0]); setNote(''); setError(''); onClose() }
  const save = async (e?: React.FormEvent) => {
    e?.preventDefault()
    if (!product || busy) return
    const n = Number(qty)
    if (!Number.isFinite(n) || n <= 0) { setError('Enter a quantity above 0.'); return }
    if (n > product.stock) { setError(`You only have ${formatNumber(product.stock)} in stock.`); return }
    if (reason === 'Other' && !note.trim()) { setError('Write a short reason in the note.'); return }
    setBusy(true)
    try {
      await removeStock(product.id, n, note.trim() ? `${reason}: ${note.trim()}` : reason)
      notify(`Removed ${formatNumber(n)} from ${product.name}`)
      close()
    } catch (err) { notify(errorText(err), 'error') } finally { setBusy(false) }
  }

  return (
    <Modal open={!!product} title="Remove stock" onClose={close}
      footer={<><Button onClick={close}>Cancel</Button><Button variant="primary" disabled={busy} onClick={() => save()}>{busy ? 'Saving…' : 'Remove stock'}</Button></>}>
      {product && (
        <form onSubmit={save} className="flex flex-col gap-4">
          <div className="flex items-center gap-3 rounded-lg bg-canvas p-3">
            <ProductThumb product={product} size={40} />
            <div className="min-w-0">
              <p className="truncate font-medium">{product.name}</p>
              <p className="text-sm text-ink-muted">Current stock: <b className="text-ink">{formatNumber(product.stock)}</b></p>
            </div>
          </div>
          <Field label="Quantity to remove" htmlFor="remove-qty" error={error}
            hint={qty && Number(qty) > 0 && Number(qty) <= product.stock ? `Stock after: ${formatNumber(product.stock - Number(qty))}` : undefined}>
            <Input id="remove-qty" type="number" inputMode="numeric" min="1" value={qty} invalid={!!error}
              onChange={e => { setQty(e.target.value); setError('') }} />
          </Field>
          <Field label="Reason" htmlFor="remove-reason">
            <Select id="remove-reason" value={reason} onChange={e => { setReason(e.target.value); setError('') }}>
              {REMOVE_REASONS.map(r => <option key={r}>{r}</option>)}
            </Select>
          </Field>
          <Field label={reason === 'Other' ? 'Note' : 'Note (optional)'} htmlFor="remove-note" hint="Saved in the stock history with your name and the date.">
            <Input id="remove-note" value={note} onChange={e => { setNote(e.target.value); setError('') }} />
          </Field>
          <button type="submit" hidden />
        </form>
      )}
    </Modal>
  )
}

export function DeleteProductModal({ product, onClose, onDone }: { product: Product | null; onClose: () => void; onDone?: () => void }) {
  const { deleteProduct } = useStore()
  const notify = useToast()
  const [busy, setBusy] = useState(false)
  const run = async () => {
    if (!product || busy) return
    setBusy(true)
    try {
      const result = await deleteProduct(product.id)
      notify(result === 'deleted' ? `${product.name} deleted` : `${product.name} has sales or stock history, so it was archived instead`)
      onClose(); onDone?.()
    } catch (err) { notify(errorText(err), 'error') } finally { setBusy(false) }
  }
  return (
    <Modal open={!!product} title="Delete product" onClose={onClose}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={busy} onClick={run}>{busy ? 'Deleting…' : 'Delete'}</Button></>}>
      {product && (
        <div className="space-y-3 text-sm leading-relaxed">
          <p>Delete <b>{product.name}</b>?</p>
          <p className="text-ink-muted">If it was never sold, bought or moved in stock, it is removed for good. If it has any history, it is <b className="text-ink">archived</b> instead, so your invoices and stock records stay complete.</p>
        </div>
      )}
    </Modal>
  )
}

interface DetailsProps {
  product: Product | null
  onClose: () => void
  onRestock: (p: Product) => void
  onArchive: (p: Product) => void
  onRemoveStock: (p: Product) => void
  onDelete: (p: Product) => void
}

export function ProductDetails({ product, onClose, onRestock, onArchive, onRemoveStock, onDelete }: DetailsProps) {
  const { loadHistory, setStatus } = useStore()
  const { go } = useNav()
  const notify = useToast()
  const [history, setHistory] = useState<Transaction[] | null>(null)
  const productId = product?.id
  const stockNow = product?.stock
  useEffect(() => {
    if (!productId) return
    let cancelled = false
    setHistory(null)
    loadHistory(productId).then(h => { if (!cancelled) setHistory(h) }).catch(() => { if (!cancelled) setHistory([]) })
    return () => { cancelled = true }
  }, [productId, stockNow, loadHistory])
  if (!product) return null
  const margin = product.sellingPrice - product.costPrice
  const marginPct = product.sellingPrice > 0 ? Math.round((margin / product.sellingPrice) * 100) : 0
  const archived = product.status === 'archived'

  return (
    <Modal open variant="drawer" title="Product details" onClose={onClose}
      footer={
        <div className="flex w-full flex-wrap justify-end gap-2">
          <Button icon={<Trash2 size={16} />} variant="danger" onClick={() => onDelete(product)}>Delete</Button>
          {archived
            ? <Button icon={<ArchiveRestore size={16} />} onClick={() => setStatus(product.id, 'active').then(() => notify(`${product.name} restored`), err => notify(errorText(err), 'error'))}>Restore</Button>
            : <Button icon={<Archive size={16} />} variant="danger" onClick={() => onArchive(product)}>Archive</Button>}
          <Button icon={<Pencil size={16} />} onClick={() => { onClose(); go('product-edit', { editingId: product.id }) }}>Edit</Button>
          {!archived && product.trackStock && product.stock > 0 && <Button icon={<PackageMinus size={16} />} onClick={() => onRemoveStock(product)}>Remove stock</Button>}
          {!archived && product.trackStock && <Button variant="primary" icon={<PackagePlus size={16} />} onClick={() => onRestock(product)}>Restock</Button>}
        </div>
      }>
      <div className="flex items-start gap-4">
        <ProductThumb product={product} size={88} />
        <div className="min-w-0">
          <h3 className="text-lg font-semibold leading-snug">{product.name}</h3>
          <p className="mt-1 text-sm text-ink-muted">{product.sku} · {product.category}</p>
          <div className="mt-2 flex gap-1.5">
            {archived ? <Badge>Archived</Badge> : <Badge tone="green">Active</Badge>}
            <StockBadge product={product} />
          </div>
        </div>
      </div>

      {product.description && <p className="mt-5 text-sm leading-relaxed text-ink">{product.description}</p>}

      {(product.supplierName || product.supplierUrl) && (
        <div className="mt-5 flex items-center justify-between gap-3 rounded-lg border border-line px-4 py-3">
          <div className="min-w-0">
            <p className="text-xs text-ink-muted">Supplier</p>
            <p className="truncate text-sm font-medium">{product.supplierName || 'Supplier link'}</p>
          </div>
          <ReorderLink product={product} size="sm" />
        </div>
      )}

      <dl className="mt-5 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line text-sm">
        {[
          ['In stock', product.trackStock ? formatNumber(product.stock) : 'Not tracked'],
          ['Minimum stock', formatNumber(product.minStock)],
          ['SKU', product.sku || '—'],
          ['Date added', new Date(product.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })],
          ['Selling price', formatSRD(product.sellingPrice)],
          ['Cost price', formatSRD(product.costPrice)],
          ...(product.priceUsd != null || product.priceEur != null ? [['Other prices', [product.priceUsd != null && `USD ${product.priceUsd.toFixed(2)}`, product.priceEur != null && `EUR ${product.priceEur.toFixed(2)}`].filter(Boolean).join(' · ')]] : []),
          ['Margin', `${formatSRD(margin)} (${marginPct}%)`],
          ['Stock value (cost)', formatSRD(product.stock * product.costPrice)],
        ].map(([k, v]) => (
          <div key={k} className="bg-white px-4 py-3">
            <dt className="text-xs text-ink-muted">{k}</dt>
            <dd className="mt-0.5 font-medium">{v}</dd>
          </div>
        ))}
      </dl>

      <h4 className="mb-2 mt-6 text-sm font-semibold">Recent stock movements</h4>
      {history === null
        ? <p className="text-sm text-ink-muted">Loading…</p>
        : history.length === 0
        ? <p className="text-sm text-ink-muted">No movements yet.</p>
        : <ul className="divide-y divide-line rounded-lg border border-line">
            {history.map(t => (
              <li key={t.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                <span className="min-w-0">
                  <span className="block truncate">{t.reference}</span>
                  <span className="block text-xs text-ink-muted">{formatDateTime(t.date)}{t.by ? ` · ${t.by}` : ''}</span>
                </span>
                <span className={t.change < 0 ? 'font-medium text-ink' : 'font-medium text-emerald-700'}>
                  {t.change < 0 ? '−' : '+'}{formatNumber(t.quantity)}
                </span>
              </li>
            ))}
          </ul>}
    </Modal>
  )
}
