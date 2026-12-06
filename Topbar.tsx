import { useEffect, useState } from 'react'
import { Bell, LogOut, Menu as MenuIcon, Search, Settings, UserRound } from 'lucide-react'
import { useNav, useSession, useStore } from '../../store'
import { PAGE_TITLES } from '../../lib/nav'
import { Menu, MenuItem } from '../ui/Menu'
import { ProductThumb } from '../ProductThumb'
import { productLevel } from '../../lib/format'

export function Topbar({ onOpenMenu }: { onOpenMenu: () => void }) {
  const { page, go, search } = useNav()
  const { products } = useStore()
  const session = useSession()
  const initials = (session.email || 'U').slice(0, 2).toUpperCase()
  const [query, setQuery] = useState(search)
  useEffect(() => { setQuery(search) }, [search])
  const lowStock = products.filter(p => p.status === 'active' && productLevel(p) !== 'ok')

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    go('inventory', { search: query.trim() })
  }

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-line bg-white px-4 sm:px-6">
      <button type="button" onClick={onOpenMenu} aria-label="Open menu"
        className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-ink-muted hover:bg-canvas lg:hidden">
        <MenuIcon size={20} />
      </button>
      <p className="min-w-0 truncate text-[15px] font-semibold text-ink">{PAGE_TITLES[page]}</p>

      <form onSubmit={submit} role="search" className="ml-auto hidden w-full max-w-xs md:block">
        <label htmlFor="global-search" className="sr-only">Search products</label>
        <div className="relative">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" aria-hidden />
          <input id="global-search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search products…"
            className="h-9 w-full rounded-lg border border-line bg-canvas pl-9 pr-3 text-sm placeholder:text-ink-muted focus:border-brand focus:bg-white focus:outline-none" />
        </div>
      </form>

      <div className="ml-auto flex items-center gap-1 md:ml-2">
        <Menu className="w-80" trigger={({ toggle }) => (
          <button type="button" onClick={toggle} aria-label={`Notifications, ${lowStock.length} new`}
            className="relative inline-flex h-10 w-10 items-center justify-center rounded-lg text-ink-muted hover:bg-canvas hover:text-ink">
            <Bell size={19} />
            {lowStock.length > 0 && <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-brand" aria-hidden />}
          </button>
        )}>
          {close => (
            <div>
              <p className="border-b border-line px-4 py-3 text-sm font-semibold">Notifications</p>
              {lowStock.length === 0
                ? <p className="px-4 py-6 text-center text-sm text-ink-muted">You're all caught up.</p>
                : <ul className="max-h-80 overflow-y-auto py-1">
                    {lowStock.map(p => (
                      <li key={p.id}>
                        <button type="button" onClick={() => { close(); go('inventory', { search: p.name }) }}
                          className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-canvas">
                          <ProductThumb product={p} size={32} />
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-medium">{p.name}</span>
                            <span className="block text-xs text-ink-muted">{p.stock <= 0 ? 'Out of stock' : `Low stock: ${p.stock} left (min ${p.minStock})`}</span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>}
            </div>
          )}
        </Menu>

        <Menu className="w-56" trigger={({ toggle }) => (
          <button type="button" onClick={toggle} aria-label="Account menu"
            className="ml-1 inline-flex h-9 w-9 items-center justify-center rounded-full bg-brand-soft text-sm font-semibold text-brand">
            {initials}
          </button>
        )}>
          {close => (
            <div>
              <div className="border-b border-line px-3 py-3">
                <p className="truncate text-sm font-semibold">{session.businessName}</p>
                <p className="truncate text-xs text-ink-muted">{session.email}</p>
              </div>
              <div className="py-1">
                <MenuItem icon={<UserRound size={16} />} onClick={() => { close(); go('settings') }}>My profile</MenuItem>
                <MenuItem icon={<Settings size={16} />} onClick={() => { close(); go('settings') }}>Settings</MenuItem>
                <MenuItem icon={<LogOut size={16} />} tone="danger" onClick={() => { close(); session.signOut() }}>Sign out</MenuItem>
              </div>
            </div>
          )}
        </Menu>
      </div>
    </header>
  )
}
