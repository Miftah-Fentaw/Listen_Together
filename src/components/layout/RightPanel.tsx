import { useState } from 'react'
import { Link } from 'react-router'
import { BadgeCheck, Headphones, Lock, Plus } from 'lucide-react'
import { Art, TrackArt } from '@/components/common/Art'
import { Avatar, AvatarStack } from '@/components/common/Avatar'
import { Equalizer } from '@/components/common/Equalizer'
import { JoinRoomDialog, type JoinTarget } from '@/components/join/JoinRoomDialog'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { splitQueue } from '@/features/queue/api'
import { usePublicRooms } from '@/features/rooms/usePublicRooms'
import { PlayerSlot } from '@/features/session/RoomSession'
import { genreLabel } from '@/lib/constants'
import { isSupabaseConfigured } from '@/lib/supabase/client'
import { cn } from '@/lib/utils'
import { selectOnlineCount, useRoomStore } from '@/stores/room-store'
import type { PublicRoomSummary } from '@/types/domain'

const CARD = 'rounded-[1.25rem] bg-white/[0.06] p-3.5 shadow-[inset_0_1px_0_rgb(255_255_255/0.05)]'

function PanelHeader({ title, action }: { title: string; action?: React.ReactNode }) {
  return (
    <div className="flex h-8 items-center justify-between">
      <h2 className="text-[0.95rem] font-semibold">{title}</h2>
      {action}
    </div>
  )
}

/** While you're in a room and browsing elsewhere: the video and what's next. */
export function NowPlayingPanel() {
  const room = useRoomStore((s) => s.room)
  const queue = useRoomStore((s) => s.queue)
  const participants = useRoomStore((s) => s.participants)
  const online = useRoomStore(selectOnlineCount)
  if (!room) return null
  const { current, upcoming } = splitQueue(queue, room.currentItemId)
  const idle = room.playbackStatus === 'idle' || !room.currentVideoId
  const next = upcoming[0]
  const host = participants.find((p) => p.role === 'host')

  return (
    <div className="flex h-full flex-col gap-4 p-4">
      <PanelHeader
        title="Now playing"
        action={
          <Link to={`/r/${room.slug}`} className="text-xs font-medium text-muted-foreground hover:text-foreground">
            Open room
          </Link>
        }
      />
      <PlayerSlot className="relative h-[14.5rem] w-full shrink-0 overflow-hidden rounded-[1.25rem] bg-black">
        {idle && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-ink text-center">
            <Art variant="wave" className="size-20 rounded-2xl" />
            <p className="px-6 text-sm text-muted-foreground">Nothing playing yet</p>
          </div>
        )}
      </PlayerSlot>
      <div className="min-w-0">
        <p className="truncate text-[0.95rem] font-semibold">{current && !idle ? current.title : room.name}</p>
        <p className="truncate text-sm text-muted-foreground">{current && !idle ? (current.artist ?? 'YouTube') : 'Queue a track from the room'}</p>
      </div>

      <div className={cn(CARD, 'flex flex-col gap-2.5')}>
        <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          {room.visibility === 'private' ? <Lock className="size-3.5" aria-hidden /> : <BadgeCheck className="size-4 text-info" aria-hidden />}
          {room.visibility === 'private' ? 'Private room' : 'Public room'}
        </p>
        <p className="truncate text-[0.95rem] font-semibold">{room.name}</p>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <AvatarStack people={participants.slice(0, 3).map((p) => ({ name: p.nickname, seed: p.userId }))} size="xs" />
          <span>
            {online} listening{host ? ` · hosted by ${host.nickname}` : ''}
          </span>
        </div>
      </div>

      <div className={CARD}>
        <div className="mb-2.5 flex items-center justify-between text-xs">
          <span className="font-medium text-muted-foreground">Next in queue</span>
          <Link to={`/r/${room.slug}`} className="text-muted-foreground hover:text-foreground">
            Open queue
          </Link>
        </div>
        {next ? (
          <div className="flex items-center gap-3">
            <TrackArt seed={next.id} thumbnailUrl={next.thumbnailUrl} className="size-10 shrink-0 rounded-lg" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{next.title}</p>
              <p className="truncate text-xs text-muted-foreground">added by {next.addedByNickname}</p>
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Nothing queued after this one.</p>
        )}
      </div>
    </div>
  )
}

function toTarget(room: PublicRoomSummary): JoinTarget {
  return {
    name: room.name,
    slug: room.slug,
    listenerCount: room.listenerCount,
    maxParticipants: room.maxParticipants,
    hostNickname: room.hostNickname,
  }
}

/** Nothing joined yet: the busiest public room, and a couple more. */
export function LiveNowPanel() {
  const { rooms, loading } = usePublicRooms({ limit: 4, activeOnly: true, refreshMs: 30_000 })
  const [target, setTarget] = useState<JoinTarget | null>(null)
  const [featured, ...rest] = rooms ?? []

  let body: React.ReactNode
  if (isSupabaseConfigured && loading && !rooms) {
    body = (
      <>
        <Skeleton className="aspect-square w-full rounded-[1.25rem] bg-white/[0.06]" />
        <Skeleton className="h-4 w-2/3 bg-white/[0.06]" />
        <Skeleton className="h-24 w-full rounded-[1.25rem] bg-white/[0.06]" />
      </>
    )
  } else if (!featured) {
    body = (
      <>
        <div className="relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-[1.25rem] bg-ink">
          <Art variant="rings" className="absolute inset-0 size-full rounded-none opacity-70" />
          <Headphones className="relative size-10 text-foreground/80" aria-hidden />
        </div>
        <div>
          <p className="font-semibold">It’s quiet right now</p>
          <p className="mt-1 text-sm text-muted-foreground">No public rooms are live. Start one and it shows up here for everyone.</p>
        </div>
        <Button asChild variant="brand" size="lg" className="h-10 rounded-full">
          <Link to="/create">
            <Plus data-icon="inline-start" />
            Create a room
          </Link>
        </Button>
      </>
    )
  } else {
    body = (
      <>
        <button
          type="button"
          onClick={() => setTarget(toTarget(featured))}
          className="group relative block aspect-square w-full shrink-0 overflow-hidden rounded-[1.25rem] outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          aria-label={`Join ${featured.name}`}
        >
          <TrackArt seed={featured.id} thumbnailUrl={featured.currentThumbnailUrl} className="absolute inset-0 size-full rounded-none" />
          <span className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/70 to-transparent" aria-hidden />
          <span className="absolute bottom-3 left-3 inline-flex h-6 items-center gap-1.5 rounded-full bg-black/45 px-2.5 text-[0.7rem] font-semibold backdrop-blur">
            <span className="size-1.5 animate-live rounded-full bg-live" aria-hidden />
            Live
          </span>
        </button>
        <div className="min-w-0">
          <p className="truncate text-[0.95rem] font-semibold">{featured.name}</p>
          <p className="flex items-center gap-1.5 truncate text-sm text-muted-foreground">
            {featured.currentTitle && <Equalizer playing={featured.playbackStatus === 'playing'} className="h-3 shrink-0 text-brand" />}
            <span className="truncate">{featured.currentTitle ?? 'Waiting for music'}</span>
          </p>
        </div>
        <div className={cn(CARD, 'flex flex-col gap-2.5')}>
          <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <BadgeCheck className="size-4 text-info" aria-hidden />
            Most listeners right now
          </p>
          <p className="flex items-center gap-2 text-sm">
            <Headphones className="size-4 text-muted-foreground" aria-hidden />
            <span className="font-semibold tabular-nums">{featured.listenerCount}</span>
            <span className="text-muted-foreground">listening{genreLabel(featured.genre) ? ` · ${genreLabel(featured.genre)}` : ''}</span>
          </p>
          {featured.description && <p className="line-clamp-3 text-xs leading-relaxed text-muted-foreground">{featured.description}</p>}
          <Button variant="brand" size="lg" className="mt-1 h-9 rounded-full" onClick={() => setTarget(toTarget(featured))}>
            Join room
          </Button>
        </div>
        {rest.length > 0 && (
          <div className={CARD}>
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-medium text-muted-foreground">Also live</span>
              <Link to="/explore" className="text-muted-foreground hover:text-foreground">
                See all
              </Link>
            </div>
            <ul className="-mx-1.5 flex flex-col">
              {rest.slice(0, 3).map((room) => (
                <li key={room.id}>
                  <button
                    type="button"
                    onClick={() => setTarget(toTarget(room))}
                    className="flex w-full items-center gap-3 rounded-xl p-1.5 text-left transition-colors hover:bg-white/[0.06]"
                  >
                    <TrackArt seed={room.id} thumbnailUrl={room.currentThumbnailUrl} className="size-9 shrink-0 rounded-lg" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">{room.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">{room.listenerCount} listening</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </>
    )
  }

  return (
    <div className="flex h-full flex-col gap-4 p-4">
      <PanelHeader
        title="Live now"
        action={
          <Link to="/explore" className="text-xs font-medium text-muted-foreground hover:text-foreground">
            See all
          </Link>
        }
      />
      {body}
      {featured && rooms && rooms.length > 0 && (
        <p className="mt-auto flex items-center gap-2 text-xs text-subtle">
          <Avatar name={featured.hostNickname ?? '?'} seed={featured.hostUserId ?? featured.id} size="xs" />
          {featured.hostNickname ? `${featured.hostNickname} is hosting` : 'Waiting for a host'}
        </p>
      )}
      <JoinRoomDialog target={target} open={target !== null} onOpenChange={(o) => !o && setTarget(null)} />
    </div>
  )
}
