import { useState } from 'react'
import { Link } from 'react-router'
import {
  ArrowRight,
  Check,
  Compass,
  Globe,
  Headphones,
  Laptop,
  Link2,
  ListMusic,
  Lock,
  MessageCircle,
  Pause,
  Plus,
  Radio,
  SkipBack,
  SkipForward,
  Smartphone,
  Sparkles,
  Ticket,
  UserRound,
} from 'lucide-react'
import { Art } from '@/components/common/Art'
import { Avatar, AvatarStack } from '@/components/common/Avatar'
import { Eyebrow } from '@/components/common/Pills'
import { EmptyState, ErrorState } from '@/components/common/StateViews'
import { JoinRoomDialog, type JoinTarget } from '@/components/join/JoinRoomDialog'
import { RoomCard, RoomCardSkeleton, toCardData } from '@/components/rooms/RoomCard'
import { Button } from '@/components/ui/button'
import { usePublicRooms } from '@/features/rooms/usePublicRooms'
import { isSupabaseConfigured } from '@/lib/supabase/client'
import { RoomMock } from './landing/RoomMock'

const SECTION = 'mx-auto w-full max-w-[75rem] px-4 sm:px-6'

function FeatureCard({ icon: Icon, title, body, children }: { icon: typeof Headphones; title: string; body: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col rounded-3xl border border-white/[0.07] bg-card p-7">
      <span className="flex size-12 items-center justify-center rounded-xl border border-brand/25 bg-brand/10 text-violet-400">
        <Icon className="size-5" aria-hidden />
      </span>
      <h3 className="mt-7 text-[1.35rem] font-bold tracking-tight">{title}</h3>
      <p className="mt-2 text-[0.95rem] leading-relaxed text-muted-foreground">{body}</p>
      <div className="mt-auto pt-8" aria-hidden>
        {children}
      </div>
    </div>
  )
}

function Features() {
  return (
    <section className={`${SECTION} py-20 sm:py-28`} aria-labelledby="features">
      <div className="mx-auto max-w-3xl text-center">
        <Eyebrow>Features</Eyebrow>
        <h2 id="features" className="mt-4 text-4xl font-bold tracking-tight text-balance sm:text-[3.5rem] sm:leading-[1.08]">
          Everything a room needs. Nothing it doesn’t.
        </h2>
        <p className="mt-6 text-lg text-muted-foreground">
          Rooms open in seconds, stay perfectly in sync, and tidy themselves up when everyone has gone home.
        </p>
      </div>
      <div className="mt-14 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        <FeatureCard icon={Headphones} title="Listen Together" body="Hear the same song at the same moment, wherever your friends are.">
          <div className="flex items-center gap-3">
            <AvatarStack people={['M', 'S', 'K', 'J', 'T'].map((n) => ({ name: n, seed: n }))} size="lg" max={5} />
            <span className="text-sm text-muted-foreground">+19 listening</span>
          </div>
        </FeatureCard>
        <FeatureCard icon={Lock} title="Create Private Rooms" body="Lock a room behind an invite code. It never shows up in public search.">
          <div className="flex items-center gap-2">
            {['K', '7', 'Q', '4', 'Z', 'P'].map((c, i) => (
              <span key={i} className="flex h-12 w-9 items-center justify-center rounded-lg border border-white/10 bg-black/30 font-bold">
                {c}
              </span>
            ))}
            <Lock className="ml-1 size-5 text-violet-400" />
          </div>
        </FeatureCard>
        <FeatureCard icon={Radio} title="Real-Time Synchronization" body="The host drives playback. Everyone else stays within milliseconds.">
          <div className="flex flex-col gap-3">
            {[
              ['Host', 'M'],
              ['Listener', 'T'],
            ].map(([label, n]) => (
              <div key={label} className="flex items-center gap-3 text-sm">
                <Avatar name={n} seed={n === 'M' ? 'M' : 'T'} size="sm" />
                <span className="w-16 text-muted-foreground">{label}</span>
                <span className="h-1 flex-1 rounded-full bg-white/10">
                  <span className="block h-full w-[42%] rounded-full bg-brand" />
                </span>
                <span className="font-semibold tabular-nums">1:38</span>
              </div>
            ))}
          </div>
        </FeatureCard>
        <FeatureCard icon={ListMusic} title="Shared Playlists" body="Anyone can queue a YouTube track and see who added what.">
          <div className="flex flex-col gap-3 text-sm">
            {[
              ['Paper Lanterns', 'sam', 'blobs'],
              ['Neon Coastline', 'kai', 'vinyl'],
            ].map(([t, who, art]) => (
              <div key={t} className="flex items-center gap-3">
                <Art variant={art as 'blobs'} className="size-7 rounded-md" />
                <span className="flex-1 font-semibold">{t}</span>
                <span className="text-subtle">added by {who}</span>
              </div>
            ))}
          </div>
        </FeatureCard>
        <FeatureCard icon={MessageCircle} title="Live Chat" body="React, request and talk about the music without leaving the room.">
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-3">
              <Avatar name="K" seed="K" size="sm" />
              <span className="rounded-full bg-raised/70 px-4 py-2 text-sm">this track is unreal</span>
            </div>
            <span className="self-end rounded-full bg-brand px-4 py-1.5 text-sm">right?! adding more</span>
          </div>
        </FeatureCard>
        <FeatureCard icon={UserRound} title="No Account Required" body="Pick a nickname and you are in. No email, no password, no sign-up.">
          <div className="flex gap-3">
            <span className="flex h-12 flex-1 items-center rounded-2xl border border-brand/60 bg-black/30 px-4 text-sm">
              nightowl<span className="ml-px h-5 w-px animate-pulse bg-foreground" />
            </span>
            <span className="flex h-12 items-center rounded-full bg-brand px-8 text-sm font-semibold">Join</span>
          </div>
        </FeatureCard>
      </div>
    </section>
  )
}

function LiveNow({ onJoin }: { onJoin: (t: JoinTarget) => void }) {
  const { rooms, loading, error, reload } = usePublicRooms({ limit: 3, activeOnly: true })

  let content: React.ReactNode
  if (!isSupabaseConfigured) {
    content = (
      <EmptyState
        icon={Compass}
        title="Live rooms appear here"
        description="Connect the Supabase backend to see public rooms that are active right now."
        className="rounded-3xl border border-dashed border-white/10"
      />
    )
  } else if (loading && !rooms) {
    content = (
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 3 }, (_, i) => (
          <RoomCardSkeleton key={i} />
        ))}
      </div>
    )
  } else if (error) {
    content = <ErrorState description={error} onRetry={reload} className="rounded-3xl border border-white/[0.07]" />
  } else if (!rooms?.length) {
    content = (
      <EmptyState
        icon={Headphones}
        title="No public rooms are live right now"
        description="Be the first. Start a room and everyone who joins hears exactly what you hear."
        className="rounded-3xl border border-dashed border-white/10"
        action={
          <Button asChild size="xl">
            <Link to="/create">
              <Plus data-icon="inline-start" />
              Create a Room
            </Link>
          </Button>
        }
      />
    )
  } else {
    content = (
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {rooms.map((room) => (
          <RoomCard
            key={room.id}
            room={toCardData(room)}
            onJoin={() =>
              onJoin({
                name: room.name,
                slug: room.slug,
                listenerCount: room.listenerCount,
                maxParticipants: room.maxParticipants,
                hostNickname: room.hostNickname,
              })
            }
          />
        ))}
      </div>
    )
  }

  return (
    <section className={`${SECTION} py-16 sm:py-24`} aria-labelledby="live-now">
      <div className="mb-10 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="flex items-center gap-2 font-semibold text-red-300">
            <span className="size-2 rounded-full bg-error" aria-hidden />
            Live now
          </p>
          <h2 id="live-now" className="mt-3 text-4xl font-bold tracking-tight sm:text-5xl">
            Happening right now.
          </h2>
          <p className="mt-3 text-lg text-muted-foreground">Public rooms with people listening at this moment. Jump in, no invite needed.</p>
        </div>
        <Link to="/explore" className="inline-flex items-center gap-2 font-semibold text-violet-400 hover:text-violet-300">
          Explore all rooms
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>
      {content}
      <p className="mx-auto mt-8 flex w-fit items-center gap-2 rounded-full bg-white/[0.05] px-4 py-2 text-xs text-muted-foreground">
        <Lock className="size-3.5" aria-hidden />
        Private rooms never appear here. They are reachable only with an invite.
      </p>
    </section>
  )
}

function HowItWorks() {
  return (
    <section id="how-it-works" className={`${SECTION} scroll-mt-20 py-20 sm:py-28`} aria-labelledby="how">
      <div className="mx-auto max-w-3xl text-center">
        <Eyebrow>How it works</Eyebrow>
        <h2 id="how" className="mt-4 text-4xl font-bold tracking-tight text-balance sm:text-[3.5rem] sm:leading-[1.08]">
          From link to listening in under a minute.
        </h2>
      </div>
      <ol className="mt-16 grid gap-6 md:grid-cols-3">
        <Step n={1} title="Create or join a room" body="Name your room and choose public or private. Or pick one that is already playing.">
          <div className="flex flex-col gap-3">
            <span className="flex h-11 items-center rounded-xl border border-white/10 bg-black/30 px-4 text-sm">Late Night Lo-fi</span>
            <div className="flex rounded-full border border-white/10 bg-black/30 p-1 text-sm">
              <span className="flex flex-1 items-center justify-center gap-2 rounded-full bg-raised py-1.5 font-semibold">
                <Globe className="size-4" />
                Public
              </span>
              <span className="flex flex-1 items-center justify-center gap-2 py-1.5 text-muted-foreground">
                <Lock className="size-4" />
                Private
              </span>
            </div>
            <span className="flex h-9 items-center justify-center rounded-full bg-brand text-sm font-semibold">Create room</span>
          </div>
        </Step>
        <Step n={2} title="Invite friends" body="Share the link or the invite code. Friends join with just a nickname.">
          <div className="flex flex-col gap-5">
            <span className="flex h-11 items-center gap-2 rounded-xl border border-white/10 bg-black/30 pr-1.5 pl-3 text-sm text-muted-foreground">
              <Link2 className="size-4 shrink-0" />
              <span className="flex-1 truncate">listen-together.app/j/K7Q4ZP</span>
              <span className="rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-white">Copy</span>
            </span>
            <div className="flex items-center gap-3 text-sm text-muted-foreground">
              <AvatarStack people={['S', 'K', 'J'].map((n) => ({ name: n, seed: n }))} size="md" />
              <span className="flex-1">sam, kai and jun joined</span>
              <span className="size-2 rounded-full bg-live" />
            </div>
          </div>
        </Step>
        <Step n={3} title="Play music together" body="Queue YouTube tracks, press play, and everyone hears it in sync.">
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-4">
              <Art variant="wave" className="size-16" />
              <div>
                <p className="font-semibold">Midnight Drive</p>
                <p className="text-sm text-muted-foreground">Nova Lane</p>
              </div>
            </div>
            <div className="h-1 rounded-full bg-white/10">
              <div className="relative h-full w-[42%] rounded-full bg-white">
                <span className="absolute top-1/2 -right-1.5 size-3 -translate-y-1/2 rounded-full bg-white" />
              </div>
            </div>
            <div className="flex items-center justify-center gap-5">
              <SkipBack className="size-4 fill-current" />
              <span className="flex size-9 items-center justify-center rounded-full bg-white text-black">
                <Pause className="size-4 fill-current" />
              </span>
              <SkipForward className="size-4 fill-current" />
            </div>
          </div>
        </Step>
      </ol>
    </section>
  )
}

function Step({ n, title, body, children }: { n: number; title: string; body: string; children: React.ReactNode }) {
  return (
    <li className="flex flex-col rounded-3xl border border-white/[0.07] bg-card p-6">
      <div className="rounded-2xl border border-white/[0.06] bg-background/70 p-5" aria-hidden>
        {children}
      </div>
      <span className="mt-6 flex size-10 items-center justify-center rounded-full bg-brand font-semibold">{n}</span>
      <h3 className="mt-5 text-[1.35rem] font-bold tracking-tight">{title}</h3>
      <p className="mt-2 text-[0.95rem] leading-relaxed text-muted-foreground">{body}</p>
    </li>
  )
}

function DeviceCard({ name, role, device: Device }: { name: string; role: string; device: typeof Laptop }) {
  return (
    <div className="rounded-3xl border border-white/[0.08] bg-card p-5">
      <div className="flex items-center gap-3">
        <Avatar name={name} seed={name === 'maya' ? 'M' : 'T'} size="md" />
        <div className="flex-1">
          <p className="text-sm font-semibold">{name}</p>
          <p className="text-xs text-muted-foreground">{role}</p>
        </div>
        <Device className="size-5 text-muted-foreground" />
      </div>
      <div className="mt-4 flex items-center gap-4">
        <Art variant="wave" className="size-14" />
        <div>
          <p className="font-semibold">Midnight Drive</p>
          <p className="text-sm text-muted-foreground">Nova Lane</p>
        </div>
      </div>
      <div className="mt-4 flex items-center gap-6">
        <div className="h-1 flex-1 rounded-full bg-white/10">
          <div className="h-full w-[42%] rounded-full bg-brand" />
        </div>
        <span className="text-sm font-semibold tabular-nums">1:38</span>
      </div>
    </div>
  )
}

function SyncSection() {
  return (
    <section id="sync" className={`${SECTION} scroll-mt-20 py-10`} aria-labelledby="sync-title">
      <div className="grid items-center gap-12 rounded-[2rem] border border-white/[0.07] bg-surface p-8 sm:p-16 lg:grid-cols-2">
        <div>
          <Eyebrow>Real-time sync</Eyebrow>
          <h2 id="sync-title" className="mt-4 text-4xl font-bold tracking-tight sm:text-5xl">
            Everyone hears the same beat.
          </h2>
          <p className="mt-5 max-w-md text-lg text-muted-foreground">
            One host keeps the room in time. Every listener quietly corrects drift, so the drop hits for everyone at once.
          </p>
          <ul className="mt-10 flex flex-col gap-4">
            {['Host-controlled play, pause, seek and skip', 'Automatic drift correction every few seconds', 'Late joiners start at the exact same moment'].map(
              (item) => (
                <li key={item} className="flex items-center gap-3">
                  <span className="flex size-6 items-center justify-center rounded-full bg-live/15 text-green-400">
                    <Check className="size-3.5" strokeWidth={3} aria-hidden />
                  </span>
                  {item}
                </li>
              ),
            )}
          </ul>
        </div>
        <div className="relative mx-auto flex w-full max-w-md flex-col items-stretch" aria-hidden>
          <div className="glow-hero pointer-events-none absolute -inset-16" />
          <DeviceCard name="maya" role="Host · MacBook" device={Laptop} />
          <span className="relative z-10 -my-2.5 mx-auto rounded-full border border-live/30 bg-[#0b1f12] px-3 py-1 text-xs font-semibold text-green-400">
            ● Synced · 18 ms
          </span>
          <DeviceCard name="theo" role="Listener · iPhone" device={Smartphone} />
        </div>
      </div>
    </section>
  )
}

export function LandingPage() {
  const [target, setTarget] = useState<JoinTarget | null>(null)

  return (
    <>
      <section className="relative overflow-hidden">
        <div className="glow-hero pointer-events-none absolute inset-x-0 top-0 -z-10 h-[52rem]" />
        <div className={`${SECTION} flex flex-col items-center pt-16 text-center sm:pt-24`}>
          <span className="inline-flex items-center gap-2 rounded-full border border-brand/30 bg-brand/10 px-3.5 py-1.5 text-sm font-semibold text-violet-300">
            <Sparkles className="size-3.5" aria-hidden />
            <span className="sm:hidden">No sign-up needed</span>
            <span className="hidden sm:inline">No sign-up. Just pick a nickname.</span>
          </span>
          <h1 className="mt-8 text-[3.4rem] leading-[1.02] font-bold tracking-[-0.03em] sm:text-7xl lg:text-[6.5rem]">
            Music is better
            <br />
            together.
          </h1>
          <p className="mt-6 max-w-xl text-lg text-muted-foreground sm:text-xl">
            Create a room, invite your friends, and experience music together in real time.
          </p>
          <div className="mt-10 flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:gap-4">
            <Button asChild size="2xl">
              <Link to="/create">
                <Plus data-icon="inline-start" />
                Create a Room
              </Link>
            </Button>
            <Button asChild size="2xl" variant="dark">
              <Link to="/explore">
                <Compass data-icon="inline-start" />
                Explore Public Rooms
              </Link>
            </Button>
          </div>
          <ul className="mt-8 hidden flex-wrap justify-center gap-x-9 gap-y-2 text-sm text-muted-foreground sm:flex">
            {['Free to use', 'No account needed', 'Works in any browser'].map((t) => (
              <li key={t} className="flex items-center gap-2">
                <Check className="size-4 text-green-400" aria-hidden />
                {t}
              </li>
            ))}
          </ul>
        </div>
        <div className={`${SECTION} mt-16 hidden md:block`}>
          <RoomMock />
        </div>
      </section>

      <div className="md:hidden">
        <LiveNow onJoin={setTarget} />
      </div>
      <Features />
      <div className="hidden md:block">
        <LiveNow onJoin={setTarget} />
      </div>
      <HowItWorks />
      <SyncSection />

      <section className={`${SECTION} py-24`}>
        <div className="glow-card relative overflow-hidden rounded-[2rem] border border-brand/20 px-6 py-16 text-center sm:py-24">
          <h2 className="text-4xl font-bold tracking-tight text-balance sm:text-6xl">Start listening together.</h2>
          <p className="mx-auto mt-4 max-w-xl text-lg text-muted-foreground">
            Open a room in seconds and send the link. Your friends are one nickname away.
          </p>
          <div className="mt-10 flex flex-col justify-center gap-3 sm:flex-row sm:gap-4">
            <Button asChild size="2xl" variant="white">
              <Link to="/create">
                <Plus data-icon="inline-start" />
                Create a Room
              </Link>
            </Button>
            <Button asChild size="2xl" variant="dark">
              <Link to="/join">
                <Ticket data-icon="inline-start" />
                Join with a code
              </Link>
            </Button>
          </div>
        </div>
      </section>

      <JoinRoomDialog target={target} open={target !== null} onOpenChange={(o) => !o && setTarget(null)} />
    </>
  )
}
