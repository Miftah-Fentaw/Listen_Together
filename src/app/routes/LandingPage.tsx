import { useState } from 'react'
import { Link } from 'react-router'
import {
  BadgeCheck,
  Compass,
  Globe,
  Headphones,
  Link2,
  ListMusic,
  Lock,
  MessageCircle,
  Play,
  Plus,
  Radio,
  Ticket,
  UserRound,
  type LucideIcon,
} from 'lucide-react'
import { SectionHeader } from '@/components/common/Pills'
import { EmptyState, ErrorState } from '@/components/common/StateViews'
import { JoinRoomDialog, type JoinTarget } from '@/components/join/JoinRoomDialog'
import { PAGE } from '@/components/layout/page'
import { PageHeader } from '@/components/layout/PageHeader'
import { joinTarget } from '@/components/rooms/join-target'
import { RoomList, RoomListSkeleton } from '@/components/rooms/RoomList'
import { Button } from '@/components/ui/button'
import { usePublicRooms } from '@/features/rooms/usePublicRooms'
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
          No account needed
        </p>
        <h1 id="hero-title" className="text-[2.6rem] leading-[1.02] font-bold tracking-[-0.03em] sm:text-[3.4rem] 2xl:text-6xl">
          Listen Together
        </h1>
        <p className="flex items-center gap-2 text-sm text-foreground/80">
          <Headphones className="size-4" aria-hidden />
          {people > 0 ? `${people.toLocaleString()} ${people === 1 ? 'person' : 'people'} listening right now` : 'Same song, same second, wherever you are'}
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
    <section aria-labelledby="popular" className="mt-9">
      <SectionHeader
        title={<span id="popular">Popular rooms</span>}
        action={
          <Link to="/explore" className="font-medium hover:text-foreground">
            See all
          </Link>
        }
      />
      {content}
    </section>
  )
}

const STEPS: { icon: LucideIcon; title: string; body: string }[] = [
  { icon: Plus, title: 'Start a room', body: 'Name it, pick public or private. It’s ready in seconds.' },
  { icon: Link2, title: 'Send the link', body: 'Friends join with the link or an 8-character code and just a nickname.' },
  { icon: Play, title: 'Press play', body: 'Queue YouTube tracks. Everyone hears the same second, wherever they are.' },
]

const FEATURES: { icon: LucideIcon; title: string; body: string }[] = [
  { icon: Radio, title: 'In sync', body: 'The host drives playback; every listener quietly corrects drift.' },
  { icon: ListMusic, title: 'Shared queue', body: 'Anyone the host allows can add, reorder and skip.' },
  { icon: MessageCircle, title: 'Live chat', body: 'Talk about the track without leaving the room.' },
  { icon: Lock, title: 'Private rooms', body: 'Invite-only rooms never show up in search.' },
  { icon: Globe, title: 'Any browser', body: 'Desktop or phone. Nothing to install.' },
  { icon: UserRound, title: 'No accounts', body: 'A nickname is all it takes. Rooms vanish when everyone leaves.' },
]

function HowItWorks() {
  return (
    <section id="how-it-works" className="mt-12 scroll-mt-6" aria-labelledby="how">
      <SectionHeader title={<span id="how">How it works</span>} />
      <ol className="grid gap-3 md:grid-cols-3">
        {STEPS.map(({ icon: Icon, title, body }, i) => (
          <li key={title} className="flex flex-col gap-4 rounded-[1.5rem] bg-white/[0.05] p-5 shadow-[inset_0_1px_0_rgb(255_255_255/0.05)]">
            <div className="flex items-center justify-between">
              <span className="flex size-11 items-center justify-center rounded-full bg-white/10">
                <Icon className="size-5" aria-hidden />
              </span>
              <span className="text-sm font-semibold text-subtle tabular-nums">0{i + 1}</span>
            </div>
            <div>
              <h3 className="font-semibold">{title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{body}</p>
            </div>
          </li>
        ))}
      </ol>

      <ul className="mt-3 grid gap-x-3 gap-y-1 rounded-[1.5rem] bg-white/[0.03] p-2 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map(({ icon: Icon, title, body }) => (
          <li key={title} className="flex items-start gap-3 rounded-2xl p-3">
            <Icon className="mt-0.5 size-4.5 shrink-0 text-brand" aria-hidden />
            <p className="text-sm">
              <span className="font-semibold">{title}.</span> <span className="text-muted-foreground">{body}</span>
            </p>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function LandingPage() {
  const [target, setTarget] = useState<JoinTarget | null>(null)
  // The hero shows the busiest room's artwork and the live headcount.
  const { rooms } = usePublicRooms({ limit: 12, activeOnly: true, refreshMs: 30_000 })
  const people = rooms?.reduce((sum, r) => sum + r.listenerCount, 0) ?? 0
  const top = rooms?.find((r) => r.currentThumbnailUrl)

  return (
    <div className={`${PAGE} pt-2 lg:pt-4`}>
      <PageHeader crumbs={[{ label: 'Home', to: '/' }, { label: 'Discover' }]} className="max-lg:hidden" />
      <div className="mt-3 lg:mt-2">
        <Hero top={top} people={people} />
      </div>
      <PopularRooms onJoin={setTarget} />
      <HowItWorks />
      <JoinRoomDialog target={target} open={target !== null} onOpenChange={(o) => !o && setTarget(null)} />
    </div>
  )
}
