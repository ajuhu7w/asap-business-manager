import { X } from 'lucide-react'
import { NAV_ITEMS } from './nav'
import { useNav } from './store'
import { cn } from './format'
import type { PageKey } from './types'

const activeFor = (page: PageKey): PageKey =>
  page === 'product-new' || page === 'product-edit' ? 'inventory' : page === 'invoice-new' || page === 'invoice-view' ? 'invoices' : page

export function Sidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { page, go } = useNav()
  const active = activeFor(page)

  const nav = (
    <nav aria-label="Main" className="flex flex-1 flex-col gap-0.5 px-3">
      {NAV_ITEMS.map(({ key, label, icon: Icon }) => (
        <a key={key} href={`#${key}`}
          onClick={e => { e.preventDefault(); go(key); onClose() }}
          aria-current={active === key ? 'page' : undefined}
          className={cn('flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors',
            active === key ? 'bg-brand-soft text-brand' : 'text-ink-muted hover:bg-canvas hover:text-ink')}>
          <Icon size={18} strokeWidth={1.9} aria-hidden />
          {label}
        </a>
      ))}
    </nav>
  )

  const brand = (
    <div className="flex h-16 items-center gap-2 px-6">
      <span className="text-[22px] font-bold italic tracking-tight text-brand">ASAP</span>
      <span className="text-sm font-medium text-ink-muted">Business Manager</span>
    </div>
  )

  return (
    <>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-line bg-white lg:flex">
        {brand}
        <div className="mt-2 flex flex-1 flex-col">{nav}</div>
        <p className="px-6 py-4 text-xs text-ink-muted">Version 0.3</p>
      </aside>

      {open && (
        <div className="fixed inset-0 z-50 flex bg-ink/40 lg:hidden" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}>
          <aside className="flex h-full w-72 max-w-[85vw] flex-col border-r border-line bg-white">
            <div className="flex items-center justify-between pr-3">
              {brand}
              <button type="button" onClick={onClose} aria-label="Close menu" className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-ink-muted hover:bg-canvas">
                <X size={18} />
              </button>
            </div>
            <div className="mt-2 flex flex-1 flex-col">{nav}</div>
          </aside>
        </div>
      )}
    </>
  )
}
