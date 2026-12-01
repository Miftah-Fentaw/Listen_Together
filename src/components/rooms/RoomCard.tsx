import { BarChart3 } from 'lucide-react'
import { TrackArt } from '@/components/common/Art'
import { Avatar, AvatarStack } from '@/components/common/Avatar'
import { CountPill } from '@/components/common/Pills'
import { cn } from '@/lib/utils'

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

function NowPlaying({ playing }: { playing: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-brand">
      <BarChart3 className={cn('size-3.5', playing && 'animate-pulse')} aria-hidden />
      {playing ? 'Now playing' : 'Paused'}
    </span>
  )
}

/** Room card (the live preview on the create page). */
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
    <article className={cn('flex flex-col rounded-[1.5rem] bg-white/[0.06] p-5 shadow-[inset_0_1px_0_rgb(255_255_255/0.06)]', className)}>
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
            className="h-9 shrink-0 rounded-full bg-brand px-6 text-sm font-semibold text-brand-foreground transition-colors hover:bg-brand/90 disabled:bg-raised disabled:text-muted-foreground"
            aria-label={full ? `${room.name} is full` : `${joinLabel} ${room.name}`}
          >
            {full ? 'Full' : joinLabel}
          </button>
        )}
      </div>
    </article>
  )
}
