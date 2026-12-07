import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { NavProvider, StoreProvider, ToastProvider, useNav, useStore } from './store'
import { AuthGate } from './auth'
import { Sidebar } from './Sidebar'
import { Topbar } from './Topbar'
import { Button } from './Button'
import { DashboardPage } from './Dashboard'
import { InventoryPage } from './Inventory'
import { ProductFormPage } from './ProductForm'
import { ComingSoonPage } from './ComingSoon'
import { PosPage } from './Pos'
import { CustomersPage } from './Customers'
import { SettingsPage } from './Settings'
import { InvoicesPage } from './Invoices'
import { InvoiceFormPage } from './InvoiceForm'
import { InvoiceViewPage } from './InvoiceView'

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
    case 'pos': return <PosPage />
    case 'inventory': return <InventoryPage />
    case 'customers': return <CustomersPage />
    case 'settings': return <SettingsPage />
    case 'invoices': return <InvoicesPage />
    case 'invoice-new': return <InvoiceFormPage key={editingId ?? 'new'} />
    case 'invoice-view': return <InvoiceViewPage key={editingId ?? 'view'} />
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
