import { Link } from 'react-router'
import { GENRES } from '@/lib/constants'
import { cn } from '@/lib/utils'
import type { PublicRoomSummary } from '@/types/domain'
import { HomeSection } from './HomeSection'

const N = 24
const pattern = (values: number[]) => (i: number) => values[i % values.length]

/** What each genre looks like as sound bars: its colour, and the height of bar i (0–1). */
const LOOK: Record<string, { bg: string; bar: string; wave: (i: number) => number }> = {
  lofi: { bg: '#2c3157', bar: '#a9b4f5', wave: (i) => 0.32 + 0.16 * Math.sin(i / 2.4) },
  indie: { bg: '#5a4520', bar: '#f4c96a', wave: (i) => 0.45 + 0.4 * Math.sin(i / 1.9) * Math.cos(i / 4) },
  jazz: { bg: '#6b2f20', bar: '#f5a36b', wave: (i) => 0.2 + 0.75 * Math.abs(Math.sin(i * 1.7) * Math.cos(i * 0.6)) },
  hiphop: { bg: '#1f4a3a', bar: '#6fe0a4', wave: pattern([1, 0.3, 0.45, 0.3, 0.8, 0.3, 0.6, 0.25]) },
  electronic: { bg: '#471d5c', bar: '#da93ff', wave: (i) => 0.15 + (0.85 * (i % 6)) / 5 },
  pop: { bg: '#7a2448', bar: '#ff9cc0', wave: (i) => 0.25 + 0.7 * Math.abs(Math.sin(i * 0.655)) },
  rnb: { bg: '#4a2440', bar: '#e8a0cf', wave: (i) => 0.5 + 0.38 * Math.sin(i / 3.2) },
  rock: { bg: '#6a2121', bar: '#ff8f7a', wave: (i) => (i % 2 ? 0.55 : 0.95) - 0.2 * Math.abs(Math.sin(i * 2.1)) },
  ambient: { bg: '#1d4650', bar: '#8fdbe6', wave: (i) => 0.2 + 0.14 * Math.sin(i / 5) },
  afrobeats: { bg: '#5c4a12', bar: '#ffd75e', wave: pattern([1, 0.3, 0.3, 0.9, 0.3, 0.3, 0.8, 0.35]) },
  classical: { bg: '#3d3a33', bar: '#e9dfc6', wave: (i) => 0.12 + 0.85 * Math.sin((Math.PI * (i / (N - 1)) ** 1.8)) },
  latin: { bg: '#6e3512', bar: '#ffb070', wave: pattern([0.95, 0.35, 0.35, 0.95, 0.35, 0.35, 0.95, 0.35, 0.35, 0.35, 0.95, 0.35, 0.95, 0.35, 0.35, 0.35]) },
  kpop: { bg: '#2a3f7a', bar: '#93baff', wave: pattern([0.4, 0.6, 0.8, 1, 0.5, 0.85, 0.5, 0.3]) },
  metal: { bg: '#2b2b2e', bar: '#c9c9d2', wave: (i) => 0.78 + 0.22 * Math.sin(i * 2.9) },
}

/** Every genre drawn as its own rhythm. Opens the live rooms for that genre. */
export function GenreWall({ rooms }: { rooms: PublicRoomSummary[] | null }) {
  return (
    <HomeSection title="Every genre moves differently" intro="Pick one to see who’s playing it.">
      <ul className="grid grid-cols-2 gap-2.5 sm:gap-3 md:grid-cols-4">
        {GENRES.filter((g) => LOOK[g.value]).map((g, index) => {
          const { bg, bar, wave } = LOOK[g.value]
          const live = rooms?.filter((r) => r.genre === g.value).length ?? 0
          // 14 genres: two wide ones fill the four-column grid exactly.
          const wide = index === 4 || index === 9
          return (
            <li key={g.value} className={cn(wide && 'md:col-span-2')}>
              <Link
                to={`/explore?genre=${g.value}`}
                className="group flex h-32 flex-col justify-between overflow-hidden rounded-[1.35rem] p-4 transition-transform duration-200 outline-none hover:-translate-y-0.5 focus-visible:ring-3 focus-visible:ring-ring sm:h-36"
                style={{ background: bg }}
              >
                <span className="flex items-start justify-between gap-2">
                  <span className="text-lg font-bold text-white sm:text-xl">{g.label}</span>
                  {live > 0 && (
                    <span className="inline-flex h-6 items-center gap-1.5 rounded-full bg-black/35 px-2.5 text-xs font-semibold text-white">
                      <span className="size-1.5 rounded-full bg-live" aria-hidden />
                      {live} live
                    </span>
                  )}
                </span>
                <span className="flex h-12 items-end gap-[3px] sm:h-14" style={{ color: bar }} aria-hidden>
                  {Array.from({ length: wide ? N * 2 : N }, (_, i) => (
                    <span
                      key={i}
                      // The second half only fits where the tile is double width.
                      className={cn('min-w-0 flex-1 origin-bottom rounded-full bg-current group-hover:animate-eq group-focus-visible:animate-eq', i >= N && 'hidden md:block')}
                      style={{ height: `${Math.max(0.08, wave(i)) * 100}%`, animationDelay: `${-i * 90}ms` }}
                    />
                  ))}
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </HomeSection>
  )
}
