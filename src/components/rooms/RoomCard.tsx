import { BarChart3 } from 'lucide-react'
import { TrackArt } from '@/components/common/Art'
import { Avatar, AvatarStack } from '@/components/common/Avatar'
import { CountPill } from '@/components/common/Pills'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import type { PublicRoomSummary } from '@/types/domain'

export interface RoomCardData {
  id: string
  name: string
  description: string | null
  hostNickname: string | null
  hostUserId: string | null
  listenerCount: number
  maxParticipants: number
  listenerPreview: { nickname: string; userId: string }[]
  currentTitle: string | null
  currentArtist: string | null
  currentThumbnailUrl: string | null
  playing: boolean
}

export function toCardData(room: PublicRoomSummary): RoomCardData {
  return { ...room, playing: room.playbackStatus === 'playing' }
}

function NowPlaying({ playing }: { playing: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-violet-400">
      <BarChart3 className={cn('size-3.5', playing && 'animate-pulse')} aria-hidden />
      {playing ? 'Now playing' : 'Paused'}
    </span>
  )
}

/** Room card from the Explore / Landing designs. */
export function RoomCard({
  room,
  onJoin,
  joinLabel = 'Join',
  className,
}: {
  room: RoomCardData
  onJoin?: () => void
  joinLabel?: string
  className?: string
}) {
  const full = room.listenerCount >= room.maxParticipants
  const others = Math.max(0, room.listenerCount - room.listenerPreview.length)
  return (
    <article className={cn('flex flex-col rounded-3xl border border-white/[0.07] bg-card p-5', className)}>
      <div className="flex items-start gap-4">
        <TrackArt seed={room.id} thumbnailUrl={room.currentThumbnailUrl} className="size-[4.5rem] shrink-0" />
        <div className="min-w-0 flex-1 pt-0.5">
          {room.currentTitle ? (
            <>
              <p className="truncate font-semibold">{room.currentTitle}</p>
              <p className="truncate text-sm text-muted-foreground">{room.currentArtist ?? 'YouTube'}</p>
              <div className="mt-1.5">
                <NowPlaying playing={room.playing} />
              </div>
            </>
          ) : (
            <>
              <p className="truncate font-semibold">No track yet</p>
              <p className="truncate text-sm text-muted-foreground">Starts when you queue a YouTube link</p>
              <p className="mt-1.5 text-xs text-subtle">Waiting for music</p>
            </>
          )}
        </div>
        <CountPill count={room.listenerCount} className="shrink-0" />
      </div>

      <h3 className="mt-5 truncate text-xl font-bold tracking-tight">{room.name}</h3>
      <p className="mt-1.5 flex items-center gap-2 text-sm text-muted-foreground">
        <Avatar name={room.hostNickname ?? '?'} seed={room.hostUserId ?? room.id} size="xs" />
        {room.hostNickname ? `Hosted by ${room.hostNickname}` : 'Waiting for a host'}
      </p>
      <p className="mt-3 line-clamp-2 min-h-[2.5rem] text-sm text-muted-foreground">{room.description ?? ''}</p>

      <div className="mt-5 flex items-center justify-between gap-3">
        <span className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
          {room.listenerPreview.length > 0 ? (
            <AvatarStack people={room.listenerPreview.map((l) => ({ name: l.nickname, seed: l.userId }))} />
          ) : null}
          <span className="truncate">
            {room.listenerPreview.length === 0
              ? 'Only you so far'
              : others > 0
                ? `+${others} listening`
                : `${room.listenerCount} listening`}
          </span>
        </span>
        {onJoin && (
          <button
            type="button"
            onClick={onJoin}
            disabled={full}
            className="h-10 shrink-0 rounded-full bg-foreground px-8 text-sm font-semibold text-background transition-colors hover:bg-white/85 disabled:bg-raised disabled:text-muted-foreground"
            aria-label={full ? `${room.name} is full` : `${joinLabel} ${room.name}`}
          >
            {full ? 'Full' : joinLabel}
          </button>
        )}
      </div>
    </article>
  )
}

/** Compact row used on mobile Explore. */
export function RoomRow({ room, onJoin }: { room: PublicRoomSummary; onJoin: () => void }) {
  const full = room.listenerCount >= room.maxParticipants
  return (
    <li className="flex items-center gap-3.5 border-b border-white/[0.06] py-3 last:border-0">
      <TrackArt seed={room.id} thumbnailUrl={room.currentThumbnailUrl} className="size-14 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{room.name}</p>
        <p className="truncate text-sm text-muted-foreground">
          {room.currentTitle ? `${room.currentTitle}${room.currentArtist ? ` · ${room.currentArtist}` : ''}` : 'Waiting for music'}
        </p>
        <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
          <span className="size-1.5 rounded-full bg-error" aria-hidden />
          {room.listenerCount} listening
        </p>
      </div>
      <button
        type="button"
        onClick={onJoin}
        disabled={full}
        className="h-9 shrink-0 rounded-full bg-foreground px-5 text-sm font-semibold text-background disabled:bg-raised disabled:text-muted-foreground"
        aria-label={`Join ${room.name}`}
      >
        {full ? 'Full' : 'Join'}
      </button>
    </li>
  )
}

export function RoomCardSkeleton() {
  return (
    <div className="flex flex-col rounded-3xl border border-white/[0.07] bg-card p-5" aria-hidden>
      <div className="flex gap-4">
        <Skeleton className="size-[4.5rem] rounded-xl bg-raised" />
        <div className="flex flex-1 flex-col gap-2 pt-1">
          <Skeleton className="h-3.5 w-2/3 bg-raised" />
          <Skeleton className="h-3 w-1/3 bg-raised" />
        </div>
        <Skeleton className="h-6 w-12 rounded-full bg-raised" />
      </div>
      <Skeleton className="mt-5 h-5 w-1/2 bg-raised" />
      <Skeleton className="mt-3 h-3 w-full bg-raised" />
      <Skeleton className="mt-2 h-3 w-4/5 bg-raised" />
      <div className="mt-5 flex items-center justify-between">
        <Skeleton className="h-7 w-28 rounded-full bg-raised" />
        <Skeleton className="h-10 w-24 rounded-full bg-raised" />
      </div>
    </div>
  )
}
