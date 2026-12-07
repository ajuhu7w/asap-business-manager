import { useRef, useState, type ReactNode } from 'react'
import { ArrowLeft, ImagePlus, Trash2, Wand2 } from 'lucide-react'
import { errorText, useNav, useStore, useToast } from './store'
import { Button } from './Button'
import { Card } from './Card'
import { Field, Input, MoneyInput, Select, Textarea } from './Field'
import { formatNumber, formatSRD } from './format'

const NEW_CATEGORY = '__new__'

function Section({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <Card className="grid gap-6 p-5 md:grid-cols-[220px_minmax(0,1fr)] md:p-6">
      <div>
        <h2 className="text-[15px] font-semibold">{title}</h2>
        <p className="mt-1 text-sm text-ink-muted">{description}</p>
      </div>
      <div className="flex flex-col gap-4">{children}</div>
    </Card>
  )
}

function resizeImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const img = new Image()
      img.onload = () => {
        const scale = Math.min(1, 480 / Math.max(img.width, img.height))
        const canvas = document.createElement('canvas')
        canvas.width = Math.round(img.width * scale)
        canvas.height = Math.round(img.height * scale)
        canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
        resolve(canvas.toDataURL('image/jpeg', 0.85))
      }
      img.onerror = reject
      img.src = reader.result as string
    }
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

export function ProductFormPage() {
  const { products, categories, addProduct, updateProduct, currency } = useStore()
  const { go, editingId } = useNav()
  const notify = useToast()
  const editing = products.find(p => p.id === editingId) ?? null
  const fileRef = useRef<HTMLInputElement>(null)

  const [form, setForm] = useState(() => ({
    name: editing?.name ?? '',
    sku: editing?.sku ?? '',
    category: editing?.category ?? categories[0] ?? '',
    newCategory: '',
    description: editing?.description ?? '',
    image: editing?.image ?? null as string | null,
    costPrice: editing ? String(editing.costPrice) : '',
    sellingPrice: editing ? String(editing.sellingPrice) : '',
    priceUsd: editing?.priceUsd != null ? String(editing.priceUsd) : '',
    priceEur: editing?.priceEur != null ? String(editing.priceEur) : '',
    stock: editing ? String(editing.stock) : '0',
    minStock: editing ? String(editing.minStock) : '5',
    supplierName: editing?.supplierName ?? '',
    supplierUrl: editing?.supplierUrl ?? '',
  }))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const set = (k: keyof typeof form, v: string | null) => { setForm(f => ({ ...f, [k]: v })); setErrors(e => ({ ...e, [k]: '' })) }

  const cost = Number(form.costPrice) || 0
  const price = Number(form.sellingPrice) || 0
  const margin = price - cost

  const suggestSku = () => {
    const words = form.name.toUpperCase().replace(/[^A-Z0-9 ]/g, ' ').split(' ').filter(Boolean)
    const letters = words.filter(w => !/\d/.test(w)).slice(0, 2).map(w => w.slice(0, 3))
    const numbers = words.filter(w => /\d/.test(w)).slice(0, 1)
    const base = [...letters, ...numbers].join('-') || 'ITEM'
    let sku = base, i = 2
    while (products.some(p => p.sku === sku && p.id !== editing?.id)) sku = `${base}-${i++}`
    set('sku', sku)
  }

  const onImage = async (file?: File) => {
    if (!file) return
    if (!file.type.startsWith('image/')) { setErrors(e => ({ ...e, image: 'Choose an image file (JPG or PNG).' })); return }
    try { set('image', await resizeImage(file)) } catch { setErrors(e => ({ ...e, image: 'This image could not be read.' })) }
  }

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (saving) return
    const category = form.category === NEW_CATEGORY ? form.newCategory.trim() : form.category
    const next: Record<string, string> = {}
    if (!form.name.trim()) next.name = 'Enter the product name.'
    if (!form.sku.trim()) next.sku = 'Enter a SKU or use Suggest.'
    else if (products.some(p => p.sku.toLowerCase() === form.sku.trim().toLowerCase() && p.id !== editing?.id)) next.sku = 'Another product already uses this SKU.'
    if (!category) next.category = form.category === NEW_CATEGORY ? 'Type the new category name.' : 'Choose a category.'
    if (form.sellingPrice === '' || price < 0) next.sellingPrice = 'Enter the selling price.'
    if (form.costPrice !== '' && cost < 0) next.costPrice = 'Cost price cannot be negative.'
    if (form.priceUsd !== '' && Number(form.priceUsd) < 0) next.priceUsd = 'Price cannot be negative.'
    if (form.priceEur !== '' && Number(form.priceEur) < 0) next.priceEur = 'Price cannot be negative.'
    if (!editing && (form.stock === '' || Number(form.stock) < 0)) next.stock = 'Enter 0 or more.'
    if (form.minStock === '' || Number(form.minStock) < 0) next.minStock = 'Enter 0 or more.'
    let supplierUrl = form.supplierUrl.trim()
    if (supplierUrl && !/^https?:\/\//i.test(supplierUrl)) supplierUrl = 'https://' + supplierUrl
    if (supplierUrl) { try { const u = new URL(supplierUrl); if (!u.hostname.includes('.')) throw new Error() } catch { next.supplierUrl = 'This does not look like a web address.' } }
    setErrors(next)
    if (Object.keys(next).length) {
      document.getElementById(`f-${Object.keys(next)[0]}`)?.focus()
      return
    }
    const data = {
      name: form.name.trim(), sku: form.sku.trim().toUpperCase(), category, description: form.description.trim(),
      image: form.image, costPrice: cost, sellingPrice: price,
      priceUsd: form.priceUsd === '' ? null : Number(form.priceUsd), priceEur: form.priceEur === '' ? null : Number(form.priceEur), minStock: Number(form.minStock),
      supplierName: form.supplierName.trim(), supplierUrl,
    }
    setSaving(true)
    try {
      if (editing) {
        await updateProduct(editing.id, data)
        notify('Product updated')
      } else {
        await addProduct(data, Number(form.stock))
        notify('Product added')
      }
      go('inventory')
    } catch (err) {
      notify(errorText(err), 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={save} noValidate className="mx-auto max-w-4xl">
      <button type="button" onClick={() => go('inventory')} className="mb-3 inline-flex items-center gap-1.5 text-sm text-ink-muted hover:text-ink">
        <ArrowLeft size={16} /> Back to inventory
      </button>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{editing ? 'Edit product' : 'Add product'}</h1>
          <p className="mt-1 text-sm text-ink-muted">{editing ? `Changes apply to ${editing.name}.` : 'Fill in the details. Fields without “optional” are required.'}</p>
        </div>
      </div>

      <div className="flex flex-col gap-4">
        <Section title="Basic information" description="How the product appears in your inventory and on sales.">
          <Field label="Product name" htmlFor="f-name" error={errors.name}>
            <Input id="f-name" value={form.name} onChange={e => set('name', e.target.value)} placeholder="e.g. ABC Powder Extinguisher 6 kg" invalid={!!errors.name} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="SKU" htmlFor="f-sku" error={errors.sku} hint="Your own product code.">
              <div className="flex gap-2">
                <Input id="f-sku" value={form.sku} onChange={e => set('sku', e.target.value)} placeholder="EXT-ABC-6" invalid={!!errors.sku} />
                <Button size="md" onClick={suggestSku} icon={<Wand2 size={16} />} disabled={!form.name.trim()}>Suggest</Button>
              </div>
            </Field>
            <Field label="Category" htmlFor="f-category" error={errors.category}>
              <Select id="f-category" value={form.category} onChange={e => set('category', e.target.value)}>
                {categories.map(c => <option key={c} value={c}>{c}</option>)}
                <option value={NEW_CATEGORY}>+ New category…</option>
              </Select>
            </Field>
          </div>
          {form.category === NEW_CATEGORY && (
            <Field label="New category name" htmlFor="f-newCategory">
              <Input id="f-newCategory" value={form.newCategory} onChange={e => set('newCategory', e.target.value)} autoFocus />
            </Field>
          )}
          <Field label="Description (optional)" htmlFor="f-description">
            <Textarea id="f-description" value={form.description} onChange={e => set('description', e.target.value)} placeholder="Size, use, what's included…" />
          </Field>
        </Section>

        <Section title="Product image" description="Optional. A clear photo helps staff find the right item.">
          <div className="flex items-center gap-4">
            <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-dashed border-line bg-canvas">
              {form.image ? <img src={form.image} alt="Product preview" className="h-full w-full object-cover" /> : <ImagePlus size={24} className="text-ink-muted" aria-hidden />}
            </div>
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => fileRef.current?.click()} icon={<ImagePlus size={16} />}>{form.image ? 'Change image' : 'Upload image'}</Button>
                {form.image && <Button variant="ghost" icon={<Trash2 size={16} />} onClick={() => set('image', null)}>Remove</Button>}
              </div>
              <p className="text-xs text-ink-muted">JPG or PNG. It will be resized automatically.</p>
              {errors.image && <p className="text-xs font-medium text-brand">{errors.image}</p>}
            </div>
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={e => { onImage(e.target.files?.[0]); e.target.value = '' }} />
          </div>
        </Section>

        <Section title="Pricing" description="Cost price is what you pay. Selling price is what the customer pays.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Cost price (optional)" htmlFor="f-costPrice" error={errors.costPrice}>
              <MoneyInput id="f-costPrice" value={form.costPrice} onChange={e => set('costPrice', e.target.value)} placeholder="0.00" invalid={!!errors.costPrice} />
            </Field>
            <Field label="Selling price" htmlFor="f-sellingPrice" error={errors.sellingPrice}>
              <MoneyInput id="f-sellingPrice" value={form.sellingPrice} onChange={e => set('sellingPrice', e.target.value)} placeholder="0.00" invalid={!!errors.sellingPrice} />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Price in USD (optional)" htmlFor="f-priceUsd" error={errors.priceUsd}
              hint={form.priceUsd === '' && price > 0 && currency?.usd ? `Empty = converted at today's rate (≈ USD ${(price / currency.usd).toFixed(2)})` : undefined}>
              <MoneyInput id="f-priceUsd" prefix="USD" value={form.priceUsd} onChange={e => set('priceUsd', e.target.value)} placeholder="0.00" invalid={!!errors.priceUsd} />
            </Field>
            <Field label="Price in EUR (optional)" htmlFor="f-priceEur" error={errors.priceEur}
              hint={form.priceEur === '' && price > 0 && currency?.eur ? `Empty = converted at today's rate (≈ EUR ${(price / currency.eur).toFixed(2)})` : undefined}>
              <MoneyInput id="f-priceEur" prefix="EUR" value={form.priceEur} onChange={e => set('priceEur', e.target.value)} placeholder="0.00" invalid={!!errors.priceEur} />
            </Field>
          </div>
          {price > 0 && form.costPrice !== '' && (
            <p className="rounded-lg bg-canvas px-3 py-2 text-sm">
              Margin per item: <b className={margin < 0 ? 'text-brand' : 'text-ink'}>{formatSRD(margin)}</b>
              <span className="text-ink-muted"> ({Math.round((margin / price) * 100)}%)</span>
            </p>
          )}
        </Section>

        <Section title="Stock" description="We warn you when stock reaches the minimum.">
          <div className="grid gap-4 sm:grid-cols-2">
            {editing ? (
              <div className="flex flex-col gap-1.5">
                <span className="text-sm font-medium">Current stock</span>
                <p className="flex h-10 items-center rounded-lg border border-line bg-canvas px-3 text-[15px]">{formatNumber(editing.stock)}</p>
                <p className="text-xs text-ink-muted">Use Restock in the inventory to add stock.</p>
              </div>
            ) : (
              <Field label="Initial stock quantity" htmlFor="f-stock" error={errors.stock}>
                <Input id="f-stock" type="number" inputMode="numeric" min="0" value={form.stock} onChange={e => set('stock', e.target.value)} invalid={!!errors.stock} />
              </Field>
            )}
            <Field label="Minimum stock alert" htmlFor="f-minStock" error={errors.minStock} hint="Shows a low-stock warning at this level.">
              <Input id="f-minStock" type="number" inputMode="numeric" min="0" value={form.minStock} onChange={e => set('minStock', e.target.value)} invalid={!!errors.minStock} />
            </Field>
          </div>
        </Section>
      </div>

      <div className="mt-4">
        <Section title="Supplier" description="Optional. Where you buy this product, so you can reorder in one click when stock is low.">
          <Field label="Supplier name (optional)" htmlFor="f-supplierName">
            <Input id="f-supplierName" value={form.supplierName} onChange={e => set('supplierName', e.target.value)} placeholder="e.g. Safety Imports N.V." />
          </Field>
          <Field label="Order link (optional)" htmlFor="f-supplierUrl" error={errors.supplierUrl}
            hint="Paste the product page on the supplier's website, or a WhatsApp link like wa.me/597… to message them.">
            <Input id="f-supplierUrl" type="url" inputMode="url" value={form.supplierUrl} onChange={e => set('supplierUrl', e.target.value)} placeholder="https://…" invalid={!!errors.supplierUrl} />
          </Field>
        </Section>
      </div>

      <div className="sticky bottom-0 -mx-4 mt-6 flex justify-end gap-2 border-t border-line bg-white/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
        <Button onClick={() => go('inventory')}>Cancel</Button>
        <Button type="submit" variant="primary" disabled={saving}>{saving ? 'Saving…' : 'Save Product'}</Button>
      </div>
    </form>
  )
}
