import type { ReactNode } from 'react'
import { Minus, Plus } from 'lucide-react'
import { cn } from '@/lib/utils'

/** − value + stepper. */
export function Stepper({
  value,
  onChange,
  min,
  max,
  step = 1,
  label,
  format = (v: number) => String(v),
  className,
}: {
  value: number
  onChange: (value: number) => void
  min: number
  max: number
  step?: number
  label: string
  format?: (v: number) => string
  className?: string
}) {
  return (
    <div className={cn('inline-flex h-12 items-center rounded-2xl bg-surface', className)} role="group" aria-label={label}>
      <button
        type="button"
        className="flex h-full w-12 items-center justify-center text-muted-foreground hover:text-foreground disabled:opacity-30"
        onClick={() => onChange(Math.max(min, value - step))}
        disabled={value <= min}
        aria-label={`Decrease ${label}`}
      >
        <Minus className="size-4.5" />
      </button>
      <span className="min-w-12 text-center text-lg font-semibold tabular-nums" aria-live="polite">
        {format(value)}
      </span>
      <button
        type="button"
        className="flex h-full w-12 items-center justify-center text-muted-foreground hover:text-foreground disabled:opacity-30"
        onClick={() => onChange(Math.min(max, value + step))}
        disabled={value >= max}
        aria-label={`Increase ${label}`}
      >
        <Plus className="size-4.5" />
      </button>
    </div>
  )
}

/** Pill segmented control (Public | Private, Chat | People …). */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  className,
  size = 'md',
  label,
}: {
  value: T
  onChange: (value: T) => void
  options: { value: T; label: ReactNode }[]
  className?: string
  size?: 'sm' | 'md'
  label: string
}) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className={cn('flex rounded-full bg-surface p-1', className)}
    >
      {options.map((o) => {
        const selected = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(o.value)}
            className={cn(
              'inline-flex flex-1 items-center justify-center gap-2 rounded-full font-semibold whitespace-nowrap transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
              size === 'sm' ? 'h-8 px-3 text-sm' : 'h-10 px-4 text-[0.95rem]',
              selected ? 'bg-white/15 text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

/** Small selectable pill (filters, capacity presets). */
export function ChoiceChip({
  selected,
  onClick,
  children,
  className,
}: {
  selected: boolean
  onClick: () => void
  children: ReactNode
  className?: string
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        'inline-flex h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
        selected ? 'border-transparent bg-white text-ink' : 'border-border bg-surface text-foreground/85 hover:border-input',
        className,
      )}
    >
      {children}
    </button>
  )
}
