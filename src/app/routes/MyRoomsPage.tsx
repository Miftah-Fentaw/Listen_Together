import { Link } from 'react-router'
import { AudioLines, ChevronRight, Globe, Lock, Plus, Ticket } from 'lucide-react'
import { Avatar } from '@/components/common/Avatar'
import { Equalizer } from '@/components/common/Equalizer'
import { SectionHeader } from '@/components/common/Pills'
import { EmptyState } from '@/components/common/StateViews'
import { PAGE, PANEL } from '@/components/layout/page'
import { Button } from '@/components/ui/button'
import { useNow } from '@/hooks/useNow'
import { usePageSeo } from '@/hooks/usePageSeo'
import { formatRelative } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useIdentityStore } from '@/stores/identity-store'
import { RECENT_ROOM_TTL_MS, useRecentRooms } from '@/stores/recent-rooms'
import { useRoomStore } from '@/stores/room-store'
import { useSessionStore } from '@/stores/session-store'

const ROW =
  'flex items-center gap-4 rounded-2xl p-3 transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:p-4'

/** The room you're in, rooms you visited in the last day, and your nickname. */
export function MyRoomsPage() {
  usePageSeo({
    title: 'My Rooms',
    description: 'View your active VibeShare listening room, recently visited rooms, and saved nickname.',
    path: '/rooms',
    noindex: true,
  })
  const room = useRoomStore((s) => (s.active && !s.exitReason ? s.room : null))
  const recent = useRecentRooms((s) => s.rooms)
  const nickname = useIdentityStore((s) => s.nickname)
  const userId = useSessionStore((s) => s.userId)
  const now = useNow(60_000)
  const others = recent.filter((r) => r.slug !== room?.slug && now - r.visitedAt < RECENT_ROOM_TTL_MS)

  return (
    <div className={`${PAGE} pt-2 lg:pt-8`}>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-4 lg:mt-0">
        <h1 className="text-3xl font-bold tracking-tight sm:text-[2.5rem]">My rooms</h1>
        {nickname && (
          <div className="flex min-w-0 items-center gap-3">
            <Avatar name={nickname} seed={userId ?? nickname} size="md" />
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">Listening as</p>
              <p className="truncate text-sm font-semibold">{nickname}</p>
            </div>
          </div>
        )}
      </div>

      {room && (
        <section aria-labelledby="listening-now" className="mt-8">
          <SectionHeader title={<span id="listening-now">Listening now</span>} />
          <Link to={`/r/${room.slug}`} className={cn(PANEL, ROW, 'hover:bg-white/[0.09]')}>
            <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-brand/15 text-brand">
              <Equalizer playing={room.playbackStatus === 'playing'} className="h-5" />
            </span>
            <span className="min-w-0 flex-1 truncate text-lg font-semibold">{room.name}</span>
            <span className="inline-flex h-9 shrink-0 items-center rounded-full bg-brand px-4 text-sm font-semibold text-brand-foreground" aria-hidden>
              Open
            </span>
          </Link>
        </section>
      )}

      {others.length > 0 && (
        <section aria-labelledby="recent" className="mt-8">
          <SectionHeader title={<span id="recent">Recent</span>} />
          <ul className="flex flex-col gap-1">
            {others.map((r) => {
              const Icon = r.visibility === 'private' ? Lock : Globe
              return (
                <li key={r.slug}>
                  <Link to={`/r/${r.slug}`} className={cn(ROW, 'hover:bg-white/[0.06]')}>
                    <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-white/[0.08] text-muted-foreground">
                      <Icon className="size-5" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{r.name}</span>
                      <span className="block truncate text-sm text-muted-foreground">
                        {r.visibility === 'private' ? 'Private' : 'Public'} · {formatRelative(new Date(r.visitedAt).toISOString())}
                      </span>
                    </span>
                    <ChevronRight className="size-5 shrink-0 text-subtle" aria-hidden />
                  </Link>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {!room && others.length === 0 && (
        <EmptyState
          icon={AudioLines}
          title="No rooms yet"
          description="Rooms you start or join show up here for a day, so you can jump back in."
          className="mt-8 rounded-3xl border border-dashed border-white/12"
          action={
            <div className="mt-2 flex flex-wrap justify-center gap-3">
              <Button asChild variant="brand" size="xl">
                <Link to="/create">
                  <Plus data-icon="inline-start" />
                  Create a room
                </Link>
              </Button>
              <Button asChild variant="glass" size="xl">
                <Link to="/join">
                  <Ticket data-icon="inline-start" />
                  Join with code
                </Link>
              </Button>
            </div>
          }
        />
      )}
    </div>
  )
}
