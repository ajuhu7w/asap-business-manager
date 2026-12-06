import { BellRing, Droplets, FireExtinguisher, HardHat, Lightbulb, Package, ShieldCheck, Wrench, type LucideIcon } from 'lucide-react'
import type { Product } from '../types'
import { cn } from '../lib/format'

const ICONS: Record<string, LucideIcon> = {
  'Fire Extinguishers': FireExtinguisher,
  'Refill Materials': Droplets,
  'Spare Parts': Wrench,
  'Safety Equipment': ShieldCheck,
  'Detection & Alarms': BellRing,
  'Signs & Lighting': Lightbulb,
  'Protective Gear': HardHat,
}

export function ProductThumb({ product, size = 40, className }: { product: Pick<Product, 'image' | 'category' | 'name'>; size?: number; className?: string }) {
  const Icon = ICONS[product.category] ?? Package
  return (
    <div className={cn('flex shrink-0 items-center justify-center overflow-hidden rounded-lg border border-line bg-canvas text-ink-muted', className)}
      style={{ width: size, height: size }}>
      {product.image
        ? <img src={product.image} alt="" className="h-full w-full object-cover" />
        : <Icon size={Math.round(size * 0.45)} strokeWidth={1.75} aria-hidden />}
    </div>
  )
}
