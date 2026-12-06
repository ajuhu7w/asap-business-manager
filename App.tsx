import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { NavProvider, StoreProvider, ToastProvider, useNav, useStore } from './store'
import { AuthGate } from './auth'
import { Sidebar } from './components/layout/Sidebar'
import { Topbar } from './components/layout/Topbar'
import { Button } from './components/ui/Button'
import { DashboardPage } from './pages/Dashboard'
import { InventoryPage } from './pages/Inventory'
import { ProductFormPage } from './pages/ProductForm'
import { ComingSoonPage } from './pages/ComingSoon'

function Screen() {
  const { page, editingId } = useNav()
  const { loading, loadError, reload } = useStore()
  if (loading) return <p className="flex items-center gap-2 py-16 text-sm text-ink-muted"><Loader2 size={16} className="animate-spin" /> Loading your data…</p>
  if (loadError) return (
    <div className="rounded-lg border border-line bg-white p-6">
      <p className="font-semibold">Could not load your data</p>
      <p className="mt-1 text-sm text-ink-muted">{loadError}</p>
      <Button className="mt-4" onClick={() => reload()}>Try again</Button>
    </div>
  )
  switch (page) {
    case 'dashboard': return <DashboardPage />
    case 'inventory': return <InventoryPage />
    case 'product-new': return <ProductFormPage key="new" />
    case 'product-edit': return <ProductFormPage key={editingId ?? 'edit'} />
    default: return <ComingSoonPage />
  }
}

function Shell() {
  const [menuOpen, setMenuOpen] = useState(false)
  return (
    <div className="min-h-screen bg-canvas">
      <Sidebar open={menuOpen} onClose={() => setMenuOpen(false)} />
      <div className="flex min-h-screen flex-col lg:pl-60">
        <Topbar onOpenMenu={() => setMenuOpen(true)} />
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:py-8">
          <Screen />
        </main>
      </div>
    </div>
  )
}

export default function App() {
  return (
    <ToastProvider>
      <AuthGate>
        {({ repo }) => (
          <StoreProvider repo={repo}>
            <NavProvider>
              <Shell />
            </NavProvider>
          </StoreProvider>
        )}
      </AuthGate>
    </ToastProvider>
  )
}
