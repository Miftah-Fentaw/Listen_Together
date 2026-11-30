import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ArrowUpDown, Check, ChevronDown, Clock3, Compass, Plus, Search, SearchX, Sparkles, Ticket, Users, X } from 'lucide-react'
import { ChoiceChip } from '@/components/common/Controls'
import { EmptyState, ErrorState } from '@/components/common/StateViews'
import { InviteCodeCard } from '@/components/join/InviteCodeCard'
import { JoinRoomDialog, type JoinTarget } from '@/components/join/JoinRoomDialog'
import { RoomCard, RoomCardSkeleton, RoomRow, toCardData } from '@/components/rooms/RoomCard'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type { RoomSort } from '@/features/rooms/api'
import { usePublicRooms } from '@/features/rooms/usePublicRooms'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { GENRES } from '@/lib/constants'
import { isSupabaseConfigured } from '@/lib/supabase/client'
import { cn } from '@/lib/utils'
import type { PublicRoomSummary } from '@/types/domain'

const SORTS: { value: RoomSort; label: string; short: string; icon: typeof Users }[] = [
  { value: 'popular', label: 'Most popular', short: 'Popular', icon: Users },
  { value: 'recent', label: 'Recent activity', short: 'Recent', icon: Clock3 },
  { value: 'newest', label: 'Newest rooms', short: 'Newest', icon: Sparkles },
]

const FEATURED_GENRES = GENRES.filter((g) => g.value !== 'other')

export function ExplorePage() {
  const [params, setParams] = useSearchParams()
  const [search, setSearch] = useState(params.get('q') ?? '')
  const sort = (SORTS.find((s) => s.value === params.get('sort'))?.value ?? 'popular') as RoomSort
  const activeOnly = params.get('all') !== '1'
  const genre = params.get('genre')
  const debounced = useDebouncedValue(search, 300)
  const searchRef = useRef<HTMLInputElement>(null)
  const [target, setTarget] = useState<JoinTarget | null>(null)

  const { rooms, loading, error, reload } = usePublicRooms({ search: debounced, sort, activeOnly, genre, limit: 48 })

  const update = (key: string, value: string | null) => {
    const next = new URLSearchParams(params)
    if (value === null) next.delete(key)
    else next.set(key, value)
    setParams(next, { replace: true })
  }

  // ⌘K / Ctrl+K focuses search.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        searchRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const join = (room: PublicRoomSummary) =>
    setTarget({
      name: room.name,
      slug: room.slug,
      listenerCount: room.listenerCount,
      maxParticipants: room.maxParticipants,
      hostNickname: room.hostNickname,
    })

  const people = rooms?.reduce((sum, r) => sum + r.listenerCount, 0) ?? 0
  const currentSort = SORTS.find((s) => s.value === sort)!

  let content: React.ReactNode
  if (!isSupabaseConfigured) {
    content = (
      <EmptyState
        icon={Compass}
        title="Backend not connected"
        description="Public rooms load from Supabase. Add your project credentials to start exploring."
        className="rounded-3xl border border-dashed border-white/10"
      />
    )
  } else if (loading && !rooms) {
    content = (
      <>
        <p className="mb-6 flex items-center gap-2 text-sm text-muted-foreground">
          <span className="size-3.5 animate-spin rounded-full border-2 border-white/20 border-t-brand" aria-hidden />
          Finding live rooms…
        </p>
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <RoomCardSkeleton key={i} />
          ))}
        </div>
      </>
    )
  } else if (error) {
    content = <ErrorState description={error} onRetry={reload} className="rounded-3xl border border-white/[0.07]" />
  } else if (!rooms?.length) {
    content = debounced || genre ? (
      <EmptyState
        icon={SearchX}
        title="No rooms match"
        description="Try a different name or genre, or start that room yourself."
        className="rounded-3xl border border-dashed border-white/10"
        action={
          <Button
            variant="dark"
            size="xl"
            onClick={() => {
              setSearch('')
              setParams(new URLSearchParams(), { replace: true })
            }}
          >
            Clear filters
          </Button>
        }
      />
    ) : (
      <EmptyState
        icon={Compass}
        title={activeOnly ? 'No public rooms are live right now' : 'No public rooms yet'}
        description="Rooms appear here while people are listening. Start one and invite your friends."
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
      <>
        <p className="mb-6 text-sm text-muted-foreground" aria-live="polite">
          {rooms.length} room{rooms.length === 1 ? '' : 's'} {activeOnly ? 'live' : 'listed'} · {people} people listening
        </p>
        <div className="hidden gap-6 md:grid md:grid-cols-2 lg:grid-cols-3">
          {rooms.map((room) => (
            <RoomCard key={room.id} room={toCardData(room)} onJoin={() => join(room)} />
          ))}
        </div>
        <ul className="md:hidden">
          {rooms.map((room) => (
            <RoomRow key={room.id} room={room} onJoin={() => join(room)} />
          ))}
        </ul>
      </>
    )
  }

  return (
    <div className="mx-auto w-full max-w-[75rem] px-4 pt-8 pb-16 sm:px-6 sm:pt-14">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-4xl font-bold tracking-tight sm:text-6xl">
            <span className="sm:hidden">Explore</span>
            <span className="hidden sm:inline">Explore rooms</span>
          </h1>
          <p className="mt-3 hidden text-lg text-muted-foreground sm:block">
            Public rooms that are live right now. Join any of them with just a nickname.
          </p>
        </div>
        <Button asChild variant="dark" size="xl" className="hidden sm:inline-flex">
          <Link to="/join">
            <Ticket data-icon="inline-start" />
            Join private room
          </Link>
        </Button>
        <Button asChild variant="dark" size="icon-lg" className="size-11 rounded-full sm:hidden" aria-label="Join private room">
          <Link to="/join">
            <Ticket className="size-5" />
          </Link>
        </Button>
      </div>

      <div className="mt-6 flex flex-col gap-3 sm:mt-12 lg:flex-row lg:items-center">
        <div className="flex h-13 items-center gap-3 rounded-full border border-white/10 bg-card px-5 focus-within:border-brand focus-within:ring-3 focus-within:ring-brand/25 lg:w-[27rem]">
          <Search className="size-5 shrink-0 text-muted-foreground" aria-hidden />
          <input
            ref={searchRef}
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              update('q', e.target.value || null)
            }}
            placeholder="Search rooms by name"
            aria-label="Search rooms by name"
            className="h-full min-w-0 flex-1 bg-transparent outline-none placeholder:text-subtle"
          />
          <kbd className="hidden rounded-md border border-white/10 bg-white/5 px-1.5 py-0.5 text-xs text-muted-foreground sm:block">⌘K</kbd>
        </div>

        <div className="no-scrollbar -mx-4 flex flex-1 items-center gap-2.5 overflow-x-auto px-4 lg:mx-0 lg:px-0">
          <button
            type="button"
            aria-pressed={activeOnly}
            onClick={() => update('all', activeOnly ? '1' : null)}
            className={cn(
              'inline-flex h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors',
              activeOnly ? 'border-live/40 bg-live/10 text-green-400' : 'border-white/10 text-muted-foreground',
            )}
          >
            <span className={cn('size-2 rounded-full', activeOnly ? 'bg-live' : 'bg-subtle')} aria-hidden />
            Active now
            {activeOnly && <X className="size-3.5" aria-hidden />}
          </button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full border border-white/10 px-4 text-sm font-semibold lg:hidden"
              >
                <ArrowUpDown className="size-4" aria-hidden />
                {currentSort.short}
                <ChevronDown className="size-4 text-muted-foreground" aria-hidden />
              </button>
            </DropdownMenuTrigger>
            <SortMenu sort={sort} onSort={(v) => update('sort', v === 'popular' ? null : v)} />
          </DropdownMenu>

          <ChoiceChip selected={!genre} onClick={() => update('genre', null)}>
            All genres
          </ChoiceChip>
          {FEATURED_GENRES.map((g) => (
            <ChoiceChip key={g.value} selected={genre === g.value} onClick={() => update('genre', genre === g.value ? null : g.value)}>
              {g.label}
            </ChoiceChip>
          ))}
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="hidden h-13 shrink-0 items-center gap-3 rounded-full border border-white/10 bg-card px-5 text-sm font-semibold lg:inline-flex"
            >
              <ArrowUpDown className="size-4.5" aria-hidden />
              {currentSort.label}
              <ChevronDown className="ml-6 size-4 text-muted-foreground" aria-hidden />
            </button>
          </DropdownMenuTrigger>
          <SortMenu sort={sort} onSort={(v) => update('sort', v === 'popular' ? null : v)} />
        </DropdownMenu>
      </div>

      <div className="mt-8">{content}</div>

      <div className="mt-12">
        <InviteCodeCard onValid={setTarget} />
      </div>

      <JoinRoomDialog target={target} open={target !== null} onOpenChange={(o) => !o && setTarget(null)} />
    </div>
  )
}

function SortMenu({ sort, onSort }: { sort: RoomSort; onSort: (sort: RoomSort) => void }) {
  return (
    <DropdownMenuContent align="end" className="w-60 rounded-2xl border border-white/[0.08] bg-card p-1.5">
      <DropdownMenuLabel className="text-[0.7rem] font-semibold tracking-wider text-muted-foreground uppercase">Sort by</DropdownMenuLabel>
      {SORTS.map(({ value, label, icon: Icon }) => (
        <DropdownMenuItem key={value} onSelect={() => onSort(value)} className={cn('h-10 rounded-xl', sort === value && 'bg-white/[0.06] font-semibold')}>
          <Icon />
          {label}
          {sort === value && <Check className="ml-auto text-violet-400" />}
        </DropdownMenuItem>
      ))}
    </DropdownMenuContent>
  )
}
