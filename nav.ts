import { BarChart3, ClipboardList, FileText, LayoutDashboard, Package, Settings, ShoppingCart, Users, Wallet, type LucideIcon } from 'lucide-react'
import type { PageKey } from './types'

export interface NavItem { key: PageKey; label: string; icon: LucideIcon }

export const NAV_ITEMS: NavItem[] = [
  { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { key: 'pos', label: 'POS', icon: ShoppingCart },
  { key: 'inventory', label: 'Inventory', icon: Package },
  { key: 'orders', label: 'Orders', icon: ClipboardList },
  { key: 'customers', label: 'Customers', icon: Users },
  { key: 'invoices', label: 'Invoices', icon: FileText },
  { key: 'expenses', label: 'Expenses', icon: Wallet },
  { key: 'reports', label: 'Reports', icon: BarChart3 },
  { key: 'settings', label: 'Settings', icon: Settings },
]

export const PAGE_TITLES: Record<PageKey, string> = {
  dashboard: 'Dashboard', pos: 'POS', inventory: 'Inventory', orders: 'Orders', customers: 'Customers',
  invoices: 'Invoices', expenses: 'Expenses', reports: 'Reports', settings: 'Settings',
  'product-new': 'Add Product', 'product-edit': 'Edit Product',
  'invoice-new': 'New Invoice', 'invoice-view': 'Invoice',
}
