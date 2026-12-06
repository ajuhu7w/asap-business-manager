import { Construction } from 'lucide-react'
import { Card, EmptyState, PageHeader } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { NAV_ITEMS } from '../lib/nav'
import { useNav } from '../store'

const NOTES: Record<string, string> = {
  pos: 'Fast checkout for walk-in customers, with receipts.',
  orders: 'Customer orders from request to delivery.',
  customers: 'Companies and their contact persons, with their history.',
  invoices: 'Invoices, payments and reminders.',
  expenses: 'Business costs by category.',
  reports: 'Sales, profit and stock reports.',
  settings: 'Business details, logo, users and preferences.',
}

export function ComingSoonPage() {
  const { page, go } = useNav()
  const item = NAV_ITEMS.find(n => n.key === page)
  const Icon = item?.icon ?? Construction
  return (
    <>
      <PageHeader title={item?.label ?? 'Coming soon'} />
      <Card>
        <EmptyState icon={<Icon size={20} />} title="This module is next on the list"
          description={`${NOTES[page] ?? ''} We are building the app one section at a time, starting with Inventory.`}
          action={<Button onClick={() => go('inventory')}>Go to Inventory</Button>} />
      </Card>
    </>
  )
}
