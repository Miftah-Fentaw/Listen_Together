import type { ReactNode } from 'react'
import { CircleCheck, Loader2, WifiOff } from 'lucide-react'
import { cn } from '@/lib/utils'

/** "● 57" listener count badge. */
export function CountPill({ count, className }: { count: number; className?: string }) {
  return (
    <span className={cn('inline-flex h-6 items-center gap-1.5 rounded-full bg-surface px-2.5 text-xs font-semibold tabular-nums', className)}>
      <span className="size-1.5 rounded-full bg-live" aria-hidden />
      {count}
      <span className="sr-only">listening</span>
    </span>
  )
}

export function LivePill({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex h-6 items-center gap-1.5 rounded-full bg-white/15 px-2.5 text-[0.65rem] font-semibold tracking-wider text-white uppercase backdrop-blur', className)}>
      <span className="size-1.5 rounded-full bg-brand" aria-hidden />
      Live
    </span>
  )
}

export type SyncState = 'synced' | 'syncing' | 'reconnecting' | 'offline' | 'idle'

/** Status pill: "✓ In sync", "Reconnecting…" … */
export function SyncPill({ state, className }: { state: SyncState; className?: string }) {
  const config = {
    synced: { icon: <CircleCheck className="size-4" />, label: 'In sync', cls: 'bg-live/12 text-live' },
    syncing: { icon: <Loader2 className="size-4 animate-spin" />, label: 'Syncing…', cls: 'bg-warn/12 text-warn' },
    reconnecting: { icon: <Loader2 className="size-4 animate-spin" />, label: 'Reconnecting…', cls: 'bg-warn/12 text-warn' },
    offline: { icon: <WifiOff className="size-4" />, label: 'Offline', cls: 'bg-error/12 text-error' },
    idle: { icon: <CircleCheck className="size-4" />, label: 'Connected', cls: 'bg-surface text-muted-foreground' },
  }[state]
  return (
    <span role="status" className={cn('inline-flex h-9 items-center gap-2 rounded-full px-3.5 text-sm font-medium', config.cls, className)}>
      {config.icon}
      {config.label}
    </span>
  )
}

export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn('text-[0.7rem] font-semibold tracking-[0.14em] text-muted-foreground uppercase', className)}>{children}</p>
}

export function FieldLabel({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn('text-[0.7rem] font-semibold tracking-wider text-muted-foreground uppercase', className)}>{children}</p>
}

/** Section heading with an optional "See all" style link on the right. */
export function SectionHeader({ title, action, className }: { title: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('mb-4 flex items-center justify-between gap-4', className)}>
      <h2 className="text-xl font-bold tracking-tight">{title}</h2>
      {action && <div className="text-sm text-muted-foreground">{action}</div>}
    </div>
  )
}
