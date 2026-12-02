import { memo, useEffect, useRef, useState } from 'react'
import { Crown, Pause, Play } from 'lucide-react'
import { useInView } from '@/hooks/useInView'
import { formatDuration } from '@/lib/format'
import { cn } from '@/lib/utils'
import { HomeSection } from './HomeSection'

const DURATION = 204

/** Same idea as the real player: a position at a moment, extrapolated while playing. */
interface Clock {
  playing: boolean
  base: number
  at: number
}

function positionOf(c: Clock, now: number): number {
  return c.playing ? (c.base + Math.max(0, now - c.at) / 1000) % DURATION : c.base
}

const FOLLOWERS = [
  { name: 'Noor', device: 'phone', delay: 320 },
  { name: 'Kofi', device: 'laptop', delay: 520 },
  { name: 'Lena', device: 'tablet', delay: 720 },
] as const

const Bars = memo(function Bars({ count, className }: { count: number; className?: string }) {
  return (
    <span className={cn('absolute inset-0 flex items-center justify-between', className)}>
      {Array.from({ length: count }, (_, i) => {
        const t = i / count
        const h = 0.22 + 0.5 * Math.abs(Math.sin(t * 19) * Math.cos(t * 7.3)) + 0.28 * Math.abs(Math.sin(t * 61))
        return <span key={i} className="w-[55%] max-w-1.5 rounded-full bg-current" style={{ height: `${Math.min(1, h) * 100}%`, width: `${55 / count}%` }} />
      })}
    </span>
  )
})

function Wave({ progress, count, className }: { progress: number; count: number; className?: string }) {
  return (
    <span className={cn('relative block', className)} aria-hidden>
      <Bars count={count} className="text-white/20" />
      <span className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - progress * 100}% 0 0)` }}>
        <Bars count={count} className="text-brand" />
      </span>
    </span>
  )
}

const FRAME = {
  phone: 'h-28 w-16 rounded-[1rem] border-[3px] sm:h-36 sm:w-[4.75rem] sm:rounded-[1.25rem]',
  laptop: 'h-20 w-full max-w-[6.75rem] rounded-t-xl border-[3px] sm:h-28 sm:max-w-[11rem]',
  tablet: 'h-24 w-[4.75rem] rounded-[0.9rem] border-[3px] sm:h-32 sm:w-[6.5rem]',
}

/** A pretend room you can host: press play or seek and watch three devices follow. */
export function SyncDemo() {
  const { ref, inView } = useInView<HTMLDivElement>()
  const [start] = useState<Clock>(() => ({
    playing: !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    base: 47,
    at: Date.now(),
  }))
  const [host, setHost] = useState(start)
  const [followers, setFollowers] = useState<Clock[]>(() => FOLLOWERS.map(() => start))
  const [catching, setCatching] = useState<boolean[]>(() => FOLLOWERS.map(() => false))
  const [pulse, setPulse] = useState(0)
  const [now, setNow] = useState(() => Date.now())
  const timers = useRef<number[]>([])

  const moving = host.playing || followers.some((f) => f.playing)
  useEffect(() => {
    if (!inView || !moving) return
    const id = window.setInterval(() => setNow(Date.now()), 100)
    return () => window.clearInterval(id)
  }, [inView, moving])
  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), [])

  const command = (patch: Partial<Pick<Clock, 'playing' | 'base'>>) => {
    const at = Date.now()
    const next: Clock = { playing: host.playing, base: positionOf(host, at), at, ...patch }
    setNow(at)
    setHost(next)
    setPulse((p) => p + 1)
    setCatching(FOLLOWERS.map(() => true))
    timers.current.forEach((t) => window.clearTimeout(t))
    timers.current = FOLLOWERS.map(({ delay }, i) =>
      window.setTimeout(() => {
        setNow(Date.now())
        setFollowers((list) => list.map((c, j) => (j === i ? next : c)))
        setCatching((list) => list.map((c, j) => (j === i ? false : c)))
      }, delay),
    )
  }

  const position = positionOf(host, now)

  return (
    <HomeSection title="Try it: you’re the host" intro="Press pause, or drag anywhere on the wave. Everyone else lands on the same second. (It’s a silent demo. Real rooms play real music.)">
      <div ref={ref}>
        <div className="hero-ink rounded-[1.75rem] border border-white/[0.07] p-5 sm:p-7">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => command({ playing: !host.playing })}
              className="flex size-14 shrink-0 items-center justify-center rounded-full bg-brand text-brand-foreground transition-transform outline-none hover:scale-105 focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-95 sm:size-16"
              aria-label={host.playing ? 'Pause for everyone' : 'Play for everyone'}
            >
              {host.playing ? <Pause className="size-7 fill-current" /> : <Play className="ml-1 size-7 fill-current" />}
            </button>
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 text-lg font-bold">
                You
                <Crown className="size-4.5 text-warn" aria-label="Host" />
              </p>
              <p className="text-sm text-muted-foreground">{host.playing ? 'Playing for everyone' : 'Paused for everyone'}</p>
            </div>
            <p className="text-2xl font-bold tabular-nums sm:text-4xl">{formatDuration(position)}</p>
          </div>
          <div className="relative mt-6 h-16 rounded-xl focus-within:ring-3 focus-within:ring-ring/50 sm:h-20">
            <Wave progress={position / DURATION} count={64} className="h-full" />
            <input
              type="range"
              min={0}
              max={DURATION - 1}
              step={1}
              value={Math.floor(position)}
              onChange={(e) => command({ base: Number(e.target.value) })}
              className="absolute inset-0 size-full cursor-pointer opacity-0"
              aria-label="Seek for everyone"
              aria-valuetext={formatDuration(position)}
            />
          </div>
        </div>

        <ul className="grid grid-cols-3 gap-2 sm:gap-4">
          {FOLLOWERS.map(({ name, device, delay }, i) => {
            const at = positionOf(followers[i], now)
            const late = catching[i]
            return (
              <li key={name} className="flex min-w-0 flex-col items-center">
                {/* The host's command travelling down to this device. */}
                <span className="relative h-12 w-px bg-white/15 sm:h-16" aria-hidden>
                  {pulse > 0 && (
                    <span
                      key={pulse}
                      className="absolute -left-[0.3125rem] size-2.5 animate-[sync-drop_linear_both] rounded-full bg-brand shadow-[0_0_14px_2px_rgb(91_212_138/0.7)]"
                      style={{ animationDuration: `${delay}ms` }}
                    />
                  )}
                </span>
                <div className="flex h-28 w-full items-end justify-center sm:h-36">
                  <div className="flex w-full flex-col items-center">
                    <div
                      className={cn(
                        'flex flex-col items-center justify-center gap-1.5 bg-ink px-1.5 transition-colors duration-300 sm:gap-2.5 sm:px-3',
                        FRAME[device],
                        late ? 'border-warn/80' : 'border-white/25',
                      )}
                    >
                      <span className="text-sm font-bold tabular-nums sm:text-lg">{formatDuration(at)}</span>
                      <Wave progress={at / DURATION} count={14} className="h-5 w-full sm:h-8" />
                    </div>
                    {device === 'laptop' && <span className="h-1.5 w-full max-w-[8rem] rounded-b-lg bg-white/25 sm:h-2 sm:max-w-[13rem]" aria-hidden />}
                  </div>
                </div>
                <p className="mt-3 text-sm font-semibold">{name}</p>
                <p className={cn('text-xs', late ? 'text-warn' : 'text-live')}>{late ? 'Catching up…' : 'In sync'}</p>
              </li>
            )
          })}
        </ul>
      </div>
    </HomeSection>
  )
}
