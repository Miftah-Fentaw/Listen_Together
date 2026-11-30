import { Crown } from 'lucide-react'
import { initials } from '@/lib/format'
import { cn } from '@/lib/utils'

const COLORS = ['#8B5CF6', '#3B82F6', '#14B8A6', '#EC4899', '#F59E0B', '#22C55E', '#F97316', '#6366F1', '#06B6D4', '#E879F9']

export function avatarColor(seed: string): string {
  let hash = 0
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) | 0
  return COLORS[Math.abs(hash) % COLORS.length]
}

const SIZES = {
  xs: 'size-5 text-[0.55rem]',
  sm: 'size-7 text-[0.68rem]',
  md: 'size-9 text-sm',
  lg: 'size-11 text-base',
  xl: 'size-14 text-xl',
}

interface Props {
  name: string
  seed: string
  size?: keyof typeof SIZES
  host?: boolean
  className?: string
  ring?: boolean
}

/** Solid-colour initial avatar; a crown marks the host. */
export function Avatar({ name, seed, size = 'md', host, className, ring }: Props) {
  return (
    <span className={cn('relative inline-flex shrink-0', className)}>
      <span
        className={cn(
          'inline-flex items-center justify-center rounded-full font-semibold text-white select-none',
          SIZES[size],
          ring && 'ring-2 ring-[var(--avatar-ring,#1c1c1e)]',
        )}
        style={{ backgroundColor: avatarColor(seed) }}
        aria-hidden
      >
        {(initials(name)[0] ?? '?').toUpperCase()}
      </span>
      {host && (
        <span className="absolute -top-1.5 -right-1.5 flex size-[1.15rem] items-center justify-center rounded-full bg-amber-400 text-black ring-2 ring-[var(--avatar-ring,#1c1c1e)]">
          <Crown className="size-2.5" strokeWidth={2.5} aria-label="Host" />
        </span>
      )}
    </span>
  )
}

export function AvatarStack({
  people,
  size = 'sm',
  max = 3,
  className,
}: {
  people: { name: string; seed: string }[]
  size?: keyof typeof SIZES
  max?: number
  className?: string
}) {
  return (
    <span className={cn('flex -space-x-2', className)}>
      {people.slice(0, max).map((p) => (
        <Avatar key={p.seed} name={p.name} seed={p.seed} size={size} ring />
      ))}
    </span>
  )
}
