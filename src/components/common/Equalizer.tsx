import { cn } from '@/lib/utils'

/** Small animated bars signalling "now playing". Static when paused. */
export function Equalizer({ playing = true, className }: { playing?: boolean; className?: string }) {
  const delays = ['0ms', '-300ms', '-600ms', '-150ms']
  return (
    <span className={cn('inline-flex h-3.5 items-end gap-[2px]', className)} aria-hidden>
      {delays.map((delay, i) => (
        <span
          key={i}
          className={cn('w-[3px] origin-bottom rounded-full bg-current', playing ? 'animate-eq' : 'scale-y-[0.35]')}
          style={{ height: '100%', animationDelay: delay }}
        />
      ))}
    </span>
  )
}

export function LiveDot({ className }: { className?: string }) {
  return <span className={cn('inline-block size-2 rounded-full bg-live animate-live', className)} aria-hidden />
}
