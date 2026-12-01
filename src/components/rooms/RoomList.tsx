import { useNavigate } from 'react-router'
import { Headphones, Lock, Play } from 'lucide-react'
import { TrackArt } from '@/components/common/Art'
import { Equalizer } from '@/components/common/Equalizer'
import { Skeleton } from '@/components/ui/skeleton'
import { genreLabel } from '@/lib/constants'
import { cn } from '@/lib/utils'
import { useRoomStore } from '@/stores/room-store'
import type { PublicRoomSummary } from '@/types/domain'

const GRID = 'grid grid-cols-[1.25rem_2.75rem_minmax(0,1fr)_auto] items-center gap-3 sm:grid-cols-[1.5rem_3rem_minmax(0,1.2fr)_minmax(0,1fr)_4.5rem_auto] sm:gap-4'

/** Numbered room list, like a tracklist: the room you're in is highlighted. */
export function RoomList({ rooms, onJoin, start = 1 }: { rooms: PublicRoomSummary[]; onJoin: (room: PublicRoomSummary) => void; start?: number }) {
  const navigate = useNavigate()
  const activeSlug = useRoomStore((s) => (s.exitReason ? null : s.active?.slug))
  return (
    <ol className="flex flex-col gap-0.5">
      {rooms.map((room, i) => {
        const mine = room.slug === activeSlug
        const full = !mine && room.listenerCount >= room.maxParticipants
        const open = () => (mine ? navigate(`/r/${room.slug}`) : onJoin(room))
        const genre = genreLabel(room.genre)
        return (
          <li key={room.id}>
            <div
              className={cn(
                GRID,
                'group relative rounded-2xl px-2.5 py-2 transition-colors sm:px-3',
                mine ? 'bg-white/[0.1] shadow-[inset_0_1px_0_rgb(255_255_255/0.06)]' : 'hover:bg-white/[0.06]',
              )}
            >
              <span className="flex justify-center text-sm text-muted-foreground tabular-nums">
                {mine ? (
                  <Equalizer playing={room.playbackStatus === 'playing'} className="h-3 text-brand" />
                ) : (
                  <>
                    <span className="group-hover:hidden">{start + i}</span>
                    <Play className="hidden size-3.5 fill-current text-foreground group-hover:block" aria-hidden />
                  </>
                )}
              </span>
              <TrackArt seed={room.id} thumbnailUrl={room.currentThumbnailUrl} className="size-11 rounded-lg sm:size-12" />
              <div className="min-w-0">
                {/* The whole row is the button; the name carries its label. */}
                <button
                  type="button"
                  onClick={open}
                  disabled={full}
                  className="block max-w-full truncate text-left text-[0.95rem] font-medium outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:ring-3 focus-visible:after:ring-ring/50 disabled:cursor-not-allowed"
                  aria-label={mine ? `Open ${room.name}` : full ? `${room.name} is full` : `Join ${room.name}`}
                >
                  {room.name}
                </button>
                <p className="truncate text-xs text-muted-foreground">
                  <span className="sm:hidden">{room.currentTitle ?? 'Waiting for music'}</span>
                  <span className="max-sm:hidden">
                    {room.hostNickname ? `Hosted by ${room.hostNickname}` : 'Waiting for a host'}
                    {genre ? ` · ${genre}` : ''}
                  </span>
                </p>
              </div>
              <p className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground max-sm:hidden">
                {room.currentTitle ? (
                  <>
                    <Equalizer playing={room.playbackStatus === 'playing'} className="h-3 shrink-0 text-foreground/60" />
                    <span className="truncate">{room.currentTitle}</span>
                  </>
                ) : (
                  <span className="truncate text-subtle">Waiting for music</span>
                )}
              </p>
              <span className="flex items-center gap-1.5 text-sm text-muted-foreground tabular-nums max-sm:hidden">
                <Headphones className="size-3.5" aria-hidden />
                {room.listenerCount}
              </span>
              <span
                className={cn(
                  'inline-flex h-8 items-center rounded-full px-3.5 text-xs font-semibold transition-colors',
                  mine ? 'bg-brand text-brand-foreground' : full ? 'bg-white/[0.06] text-muted-foreground' : 'border border-white/20 group-hover:border-white/40',
                )}
                aria-hidden
              >
                {mine ? 'Open' : full ? 'Full' : 'Join'}
              </span>
            </div>
          </li>
        )
      })}
    </ol>
  )
}

export function RoomListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="flex flex-col gap-0.5" aria-hidden>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className={cn(GRID, 'px-2.5 py-2 sm:px-3')}>
          <Skeleton className="mx-auto h-3 w-3 bg-white/[0.07]" />
          <Skeleton className="size-11 rounded-lg bg-white/[0.07] sm:size-12" />
          <div className="flex flex-col gap-2">
            <Skeleton className="h-3.5 w-2/3 bg-white/[0.07]" />
            <Skeleton className="h-3 w-1/3 bg-white/[0.07]" />
          </div>
          <Skeleton className="h-3 w-3/4 bg-white/[0.07] max-sm:hidden" />
          <Skeleton className="h-3 w-8 bg-white/[0.07] max-sm:hidden" />
          <Skeleton className="h-8 w-14 rounded-full bg-white/[0.07]" />
        </div>
      ))}
    </div>
  )
}

export function PrivateHint() {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
      <Lock className="size-3.5" aria-hidden />
      Private rooms never appear here. Use their invite code instead.
    </span>
  )
}
