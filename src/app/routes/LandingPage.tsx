import { useState } from 'react'
import { Link } from 'react-router'
import { BadgeCheck, Compass, Headphones, Play, Plus, Ticket } from 'lucide-react'
import { EmptyState, ErrorState } from '@/components/common/StateViews'
import { HowItWorks, LastCall, Questions } from '@/components/home/Closing'
import { GenreWall } from '@/components/home/GenreWall'
import { HomeSection } from '@/components/home/HomeSection'
import { InsideRoom } from '@/components/home/InsideRoom'
import { NameRoller } from '@/components/home/NameRoller'
import { SyncDemo } from '@/components/home/SyncDemo'
import { VibeShelf } from '@/components/home/VibeShelf'
import { WorldClocks } from '@/components/home/WorldClocks'
import { InviteCodeCard } from '@/components/join/InviteCodeCard'
import { JoinRoomDialog, type JoinTarget } from '@/components/join/JoinRoomDialog'
import { PAGE } from '@/components/layout/page'
import { joinTarget } from '@/components/rooms/join-target'
import { RoomList, RoomListSkeleton } from '@/components/rooms/RoomList'
import { Button } from '@/components/ui/button'
import { usePublicRooms } from '@/features/rooms/usePublicRooms'
import { usePageSeo } from '@/hooks/usePageSeo'
import { isSupabaseConfigured } from '@/lib/supabase/client'
import type { PublicRoomSummary } from '@/types/domain'

/** Big sound bars for the hero when no live room has artwork to show. */
function HeroBars() {
  const bars = [34, 58, 82, 64, 100, 72, 46, 88, 60, 38, 70, 50]
  return (
    <div
      className="absolute inset-y-0 right-0 flex w-[46%] items-center justify-center gap-[3.5%] pr-[7%] max-sm:w-[44%] max-sm:opacity-25"
      style={{ maskImage: 'linear-gradient(to right, transparent 0%, black 35%)', WebkitMaskImage: 'linear-gradient(to right, transparent 0%, black 35%)' }}
      aria-hidden
    >
      <div className="absolute inset-0 bg-[radial-gradient(60%_65%_at_55%_55%,rgb(91_212_138/0.22),transparent_70%)]" />
      {bars.map((h, i) => (
        <span
          key={i}
          className="relative w-[5.5%] origin-bottom animate-eq rounded-full bg-gradient-to-t from-brand/30 via-brand/70 to-white/90"
          style={{ height: `${h * 0.62}%`, animationDelay: `${-i * 137}ms`, animationDuration: `${1.4 + (i % 4) * 0.25}s` }}
        />
      ))}
    </div>
  )
}

function Hero({ top, people }: { top: PublicRoomSummary | undefined; people: number }) {
  const art = top?.currentThumbnailUrl
  return (
    <section className="hero-ink relative overflow-hidden rounded-[1.75rem] border border-white/[0.07] shadow-[0_30px_60px_-30px_rgb(0_0_0/0.8)]" aria-labelledby="hero-title">
      {art ? (
        <div className="absolute inset-y-0 right-0 w-[62%]" aria-hidden>
          <img
            src={art}
            alt=""
            className="size-full scale-[1.34] object-cover opacity-90"
            style={{ maskImage: 'linear-gradient(to right, transparent 0%, black 55%)', WebkitMaskImage: 'linear-gradient(to right, transparent 0%, black 55%)' }}
          />
          <span className="absolute right-4 bottom-4 inline-flex max-w-[80%] items-center gap-1.5 truncate rounded-full bg-black/50 px-3 py-1 text-xs backdrop-blur">
            <span className="size-1.5 shrink-0 animate-live rounded-full bg-live" />
            <span className="truncate">Live in {top.name}</span>
          </span>
        </div>
      ) : (
        <HeroBars />
      )}
      <div className="relative flex min-h-[15.5rem] max-w-[30rem] flex-col justify-center gap-4 p-6 sm:min-h-[18rem] sm:p-9">
        <p className="flex items-center gap-2 text-sm text-foreground/85">
          <BadgeCheck className="size-5 fill-info text-ink" aria-hidden />
          VibeShare · No account needed
        </p>
        <h1 id="hero-title" className="text-[2.6rem] leading-[1.02] font-bold tracking-[-0.03em] sm:text-[3.4rem] 2xl:text-6xl">
          Listen Together
        </h1>
        <p className="flex items-center gap-2 text-sm text-foreground/80">
          <Headphones className="size-4 shrink-0" aria-hidden />
          <span className="text-balance">
            {people > 0 ? `${people.toLocaleString()} ${people === 1 ? 'person' : 'people'} listening right now` : 'Same song, same second, wherever you are'}
          </span>
        </p>
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <Button asChild variant="brand" size="xl" className="h-11 pr-6 pl-2">
            <Link to="/create">
              <span className="flex size-8 items-center justify-center rounded-full bg-brand-foreground/10">
                <Play className="ml-0.5 size-4 fill-current" aria-hidden />
              </span>
              Start a room
            </Link>
          </Button>
          <Button asChild variant="glass" size="xl" className="h-11 px-5">
            <Link to="/join">
              <Ticket data-icon="inline-start" />
              Join with code
            </Link>
          </Button>
        </div>
      </div>
    </section>
  )
}

function PopularRooms({ onJoin }: { onJoin: (t: JoinTarget) => void }) {
  const { rooms, loading, error, reload } = usePublicRooms({ limit: 6, activeOnly: true })

  let content: React.ReactNode
  if (!isSupabaseConfigured) {
    content = (
      <EmptyState
        icon={Compass}
        title="Live rooms appear here"
        description="Connect the Supabase backend to see public rooms that are active right now."
        className="rounded-3xl border border-dashed border-white/12"
      />
    )
  } else if (loading && !rooms) {
    content = <RoomListSkeleton rows={4} />
  } else if (error) {
    content = <ErrorState description={error} onRetry={reload} className="rounded-3xl bg-white/[0.04]" />
  } else if (!rooms?.length) {
    content = (
      <EmptyState
        icon={Headphones}
        title="No public rooms are live right now"
        description="Be the first. Start a room and everyone who joins hears exactly what you hear."
        className="rounded-3xl border border-dashed border-white/12"
        action={
          <Button asChild variant="brand" size="xl">
            <Link to="/create">
              <Plus data-icon="inline-start" />
              Create a room
            </Link>
          </Button>
        }
      />
    )
  } else {
    content = <RoomList rooms={rooms} onJoin={(room) => onJoin(joinTarget(room))} />
  }

  return (
    <HomeSection
      title="Live right now"
      action={
        <Link to="/explore" className="font-medium hover:text-foreground">
          See all
        </Link>
      }
    >
      {content}
    </HomeSection>
  )
}

export function LandingPage() {
  usePageSeo({
    description:
      'VibeShare is a free Listen Together platform for real-time social music rooms. Create a public or private room, queue YouTube tracks, chat live, and listen in sync with friends — no account required.',
    path: '/',
  })
  const [target, setTarget] = useState<JoinTarget | null>(null)
  // The hero shows the busiest room's artwork and the live headcount; the genre
  // wall counts live rooms per genre.
  const { rooms } = usePublicRooms({ limit: 48, activeOnly: true, refreshMs: 30_000 })
  const people = rooms?.reduce((sum, r) => sum + r.listenerCount, 0) ?? 0
  const top = rooms?.find((r) => r.currentThumbnailUrl)

  return (
    <div className={`${PAGE} pt-4 lg:pt-6`}>
      <Hero top={top} people={people} />
      <VibeShelf />
      <PopularRooms onJoin={setTarget} />
      <SyncDemo />
      <GenreWall rooms={rooms} />
      <InsideRoom />
      <WorldClocks />
      <HowItWorks />
      <NameRoller />
      <div className="mt-16 sm:mt-20">
        <InviteCodeCard onValid={setTarget} />
      </div>
      <Questions />
      <LastCall />
      <JoinRoomDialog target={target} open={target !== null} onOpenChange={(o) => !o && setTarget(null)} />
    </div>
  )
}
