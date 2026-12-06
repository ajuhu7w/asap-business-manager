import type { ReactNode } from 'react'
import { cn } from '../../lib/format'

type Tone = 'neutral' | 'red' | 'amber' | 'green'
const tones: Record<Tone, string> = {
  neutral: 'bg-canvas text-ink-muted',
  red: 'bg-brand-soft text-brand',
  amber: 'bg-amber-50 text-amber-700',
  green: 'bg-emerald-50 text-emerald-700',
}

export function Badge({ tone = 'neutral', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex items-center whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-medium', tones[tone], className)}>
      {children}
    </span>
  )
}
