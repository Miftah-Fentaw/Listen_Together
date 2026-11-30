import type { ReactNode } from 'react'
import { CircleCheck, Loader2, WifiOff } from 'lucide-react'
import { cn } from '@/lib/utils'

/** Red "● 57" listener count badge used on room cards. */
export function CountPill({ count, className }: { count: number; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex h-6 items-center gap-1.5 rounded-full bg-error/12 px-2.5 text-xs font-semibold text-red-300 tabular-nums',
        className,
      )}
    >
      <span className="size-1.5 rounded-full bg-error" aria-hidden />
      {count}
      <span className="sr-only">listening</span>
    </span>
  )
}

export function LivePill({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex h-6 items-center gap-1.5 rounded-full bg-error/15 px-2.5 text-[0.7rem] font-semibold text-red-300', className)}>
      <span className="size-1.5 rounded-full bg-error" aria-hidden />
      LIVE
    </span>
  )
}

export function Chip({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex h-6 items-center gap-1.5 rounded-full bg-black/60 px-2.5 text-[0.7rem] font-medium text-white', className)}>
      {children}
    </span>
  )
}

export type SyncState = 'synced' | 'syncing' | 'reconnecting' | 'offline' | 'idle'

/** Header/status pill: "✓ In sync", "Reconnecting…", etc. */
export function SyncPill({ state, className }: { state: SyncState; className?: string }) {
  const config = {
    synced: { icon: <CircleCheck className="size-4" />, label: 'In sync', cls: 'border-live/30 bg-live/10 text-green-400' },
    syncing: { icon: <Loader2 className="size-4 animate-spin" />, label: 'Syncing…', cls: 'border-amber-400/30 bg-amber-400/10 text-amber-300' },
    reconnecting: { icon: <Loader2 className="size-4 animate-spin" />, label: 'Reconnecting…', cls: 'border-amber-400/30 bg-amber-400/10 text-amber-300' },
    offline: { icon: <WifiOff className="size-4" />, label: 'Offline', cls: 'border-error/30 bg-error/10 text-red-300' },
    idle: { icon: <CircleCheck className="size-4" />, label: 'Connected', cls: 'border-white/10 bg-white/5 text-muted-foreground' },
  }[state]
  return (
    <span
      role="status"
      className={cn('inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-semibold', config.cls, className)}
    >
      {config.icon}
      {config.label}
    </span>
  )
}

export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn('text-sm font-semibold text-violet-400', className)}>{children}</p>
}

export function FieldLabel({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn('text-[0.7rem] font-semibold tracking-wider text-muted-foreground uppercase', className)}>{children}</p>
}
