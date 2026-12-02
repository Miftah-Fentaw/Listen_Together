import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ArrowUpDown, Check, ChevronDown, Clock3, Compass, Plus, Search, SearchX, Sparkles, Ticket, Users, X } from 'lucide-react'
import { ChoiceChip } from '@/components/common/Controls'
import { EmptyState, ErrorState } from '@/components/common/StateViews'
import { InviteCodeCard } from '@/components/join/InviteCodeCard'
import { JoinRoomDialog, type JoinTarget } from '@/components/join/JoinRoomDialog'
import { PAGE } from '@/components/layout/page'
import { joinTarget } from '@/components/rooms/join-target'
import { PrivateHint, RoomList, RoomListSkeleton } from '@/components/rooms/RoomList'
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
import { usePageSeo } from '@/hooks/usePageSeo'
import { GENRES, genreLabel } from '@/lib/constants'
import { isSupabaseConfigured } from '@/lib/supabase/client'
import { cn } from '@/lib/utils'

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
  const activeGenreLabel = genreLabel(genre)

  usePageSeo({
    title: activeGenreLabel ? `${activeGenreLabel} Live Music Rooms` : 'Explore Live Music Rooms',
    description: activeGenreLabel
      ? `Discover live ${activeGenreLabel} Listen Together rooms on VibeShare. Pick a nickname and listen in real-time sync with friends.`
      : 'Browse live public Listen Together music rooms by genre on VibeShare. Join any room with a nickname and listen to YouTube tracks in real time.',
    path: activeGenreLabel && genre ? `/explore?genre=${encodeURIComponent(genre)}` : '/explore',
  })

  // Links can open this page with ?q=…; follow it.
  const urlQuery = params.get('q') ?? ''
  const [syncedQuery, setSyncedQuery] = useState(urlQuery)
  if (urlQuery !== syncedQuery) {
    setSyncedQuery(urlQuery)
    setSearch(urlQuery)
  }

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


  const people = rooms?.reduce((sum, r) => sum + r.listenerCount, 0) ?? 0
  const currentSort = SORTS.find((s) => s.value === sort)!

  let content: React.ReactNode
  if (!isSupabaseConfigured) {
    content = (
      <EmptyState
        icon={Compass}
        title="Backend not connected"
        description="Public rooms load from Supabase. Add your project credentials to start exploring."
        className="rounded-3xl border border-dashed border-white/12"
      />
    )
  } else if (loading && !rooms) {
    content = <RoomListSkeleton rows={6} />
  } else if (error) {
    content = <ErrorState description={error} onRetry={reload} className="rounded-3xl bg-white/[0.04]" />
  } else if (!rooms?.length) {
    content = debounced || genre ? (
      <EmptyState
        icon={SearchX}
        title="No rooms match"
        description="Try a different name or genre, or start that room yourself."
        className="rounded-3xl border border-dashed border-white/12"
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
        className="rounded-3xl border border-dashed border-white/12"
        action={
          <Button asChild variant="brand" size="xl">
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
        <p className="mb-3 px-1 text-sm text-muted-foreground" aria-live="polite">
          {rooms.length} room{rooms.length === 1 ? '' : 's'} {activeOnly ? 'live' : 'listed'} · {people} people listening
        </p>
        <RoomList rooms={rooms} onJoin={(room) => setTarget(joinTarget(room))} />
      </>
    )
  }

  return (
    <div className={`${PAGE} pt-2 lg:pt-8`}>
      <div className="mt-4 flex items-start justify-between gap-4 lg:mt-0">
        <div>
          <h1 className="text-3xl font-bold tracking-tight sm:text-[2.5rem]">Live rooms</h1>
          <p className="mt-2 hidden text-muted-foreground sm:block">
            Public rooms that are playing right now. Join any of them with just a nickname.
          </p>
        </div>
        <Button asChild variant="glass" size="xl" className="hidden h-11 sm:inline-flex">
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

      <div className="mt-6 flex flex-col gap-3 sm:mt-8 xl:flex-row xl:items-center">
        <div className="flex h-11 items-center gap-3 rounded-full bg-white/[0.08] px-4 shadow-[inset_0_1px_0_rgb(255_255_255/0.05)] focus-within:ring-3 focus-within:ring-brand/30 xl:w-[22rem]">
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
          <kbd className="hidden rounded-md bg-white/10 px-1.5 py-0.5 text-xs text-muted-foreground sm:block">⌘K</kbd>
        </div>

        <div className="no-scrollbar -mx-4 flex min-w-0 flex-1 items-center gap-2 overflow-x-auto px-4 sm:-mx-6 sm:px-6 xl:mx-0 xl:px-0">
          <button
            type="button"
            aria-pressed={activeOnly}
            onClick={() => update('all', activeOnly ? '1' : null)}
            className={cn(
              'inline-flex h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors',
              activeOnly ? 'border-live/40 bg-live/12 text-live' : 'border-border bg-surface text-muted-foreground',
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
                className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full border border-border bg-surface px-4 text-sm font-semibold xl:hidden"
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
              className="hidden h-11 shrink-0 items-center gap-3 rounded-full bg-white/[0.08] px-4 text-sm font-semibold xl:inline-flex"
            >
              <ArrowUpDown className="size-4.5" aria-hidden />
              {currentSort.label}
              <ChevronDown className="ml-2 size-4 text-muted-foreground" aria-hidden />
            </button>
          </DropdownMenuTrigger>
          <SortMenu sort={sort} onSort={(v) => update('sort', v === 'popular' ? null : v)} />
        </DropdownMenu>
      </div>

      <div className="mt-6">{content}</div>
      {rooms && rooms.length > 0 && (
        <p className="mt-4 px-1">
          <PrivateHint />
        </p>
      )}

      <div className="mt-10">
        <InviteCodeCard onValid={setTarget} />
      </div>

      <JoinRoomDialog target={target} open={target !== null} onOpenChange={(o) => !o && setTarget(null)} />
    </div>
  )
}

function SortMenu({ sort, onSort }: { sort: RoomSort; onSort: (sort: RoomSort) => void }) {
  return (
    <DropdownMenuContent align="end" className="w-60 rounded-2xl border border-border bg-popover p-1.5">
      <DropdownMenuLabel className="text-[0.7rem] font-semibold tracking-wider text-muted-foreground uppercase">Sort by</DropdownMenuLabel>
      {SORTS.map(({ value, label, icon: Icon }) => (
        <DropdownMenuItem key={value} onSelect={() => onSort(value)} className={cn('h-10 rounded-xl', sort === value && 'bg-surface font-semibold')}>
          <Icon />
          {label}
          {sort === value && <Check className="ml-auto text-brand" />}
        </DropdownMenuItem>
      ))}
    </DropdownMenuContent>
  )
}
