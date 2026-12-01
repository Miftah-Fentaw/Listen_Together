import { Crown } from 'lucide-react'
import { initials } from '@/lib/format'
import { cn } from '@/lib/utils'

// Muted, dusty tones that sit well on warm grey glass.
const COLORS = ['#C0714F', '#7E9A6E', '#C9A04A', '#7A6AA8', '#4F8A9A', '#B86F86', '#9A7C62', '#5E8C6A', '#B55D4C', '#4F78A8']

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
          ring && 'ring-2 ring-[var(--avatar-ring,#2f2e28)]',
        )}
        style={{ backgroundColor: avatarColor(seed) }}
        aria-hidden
      >
        {(initials(name)[0] ?? '?').toUpperCase()}
      </span>
      {host && (
        <span className="absolute -top-1.5 -right-1.5 flex size-[1.15rem] items-center justify-center rounded-full bg-warn text-ink ring-2 ring-[var(--avatar-ring,#2f2e28)]">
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
