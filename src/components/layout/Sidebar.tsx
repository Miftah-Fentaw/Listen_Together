import { useState } from 'react'
import { Link, NavLink, useNavigate } from 'react-router'
import { Globe, House, Lock, Plus, Radio, Search, Ticket, type LucideIcon } from 'lucide-react'
import { Avatar } from '@/components/common/Avatar'
import { Equalizer } from '@/components/common/Equalizer'
import { useNow } from '@/hooks/useNow'
import { cn } from '@/lib/utils'
import { useIdentityStore } from '@/stores/identity-store'
import { RECENT_ROOM_TTL_MS, useRecentRooms } from '@/stores/recent-rooms'
import { useRoomStore } from '@/stores/room-store'
import { useSessionStore } from '@/stores/session-store'
import { Logo, LogoMark } from './Logo'

/**
 * rail: the desktop sidebar (icons only between lg and xl, full from xl).
 * full: always labelled (mobile menu sheet).
 */
type Variant = 'rail' | 'full'

const MENU: { to: string; label: string; icon: LucideIcon; end?: boolean }[] = [
  { to: '/', label: 'Home', icon: House, end: true },
  { to: '/explore', label: 'Live rooms', icon: Radio },
  { to: '/create', label: 'Create room', icon: Plus },
  { to: '/join', label: 'Join with code', icon: Ticket },
]

function labelCls(variant: Variant) {
  return variant === 'rail' ? 'hidden xl:inline' : ''
}

function SectionTitle({ children, variant }: { children: string; variant: Variant }) {
  return (
    <p className={cn('mb-1.5 px-3 text-[0.8rem] font-semibold text-foreground/90', variant === 'rail' && 'hidden xl:block')}>{children}</p>
  )
}

const itemCls = (active: boolean, variant: Variant) =>
  cn(
    'flex h-10 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
    variant === 'rail' && 'max-xl:justify-center max-xl:px-0',
    active
      ? 'bg-white/[0.13] text-foreground shadow-[inset_0_1px_0_rgb(255_255_255/0.07)]'
      : 'text-foreground/75 hover:bg-white/[0.06] hover:text-foreground',
  )

function SearchBox({ variant, onNavigate }: { variant: Variant; onNavigate?: () => void }) {
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  return (
    <>
      {variant === 'rail' && (
        <Link to="/explore" className={cn(itemCls(false, variant), 'xl:hidden')} aria-label="Search rooms">
          <Search className="size-4.5" />
        </Link>
      )}
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault()
          navigate(q.trim() ? `/explore?q=${encodeURIComponent(q.trim())}` : '/explore')
          onNavigate?.()
        }}
        className={cn(
          'flex h-10 items-center gap-2.5 rounded-full bg-white/[0.08] px-3.5 shadow-[inset_0_1px_0_rgb(255_255_255/0.05)] focus-within:ring-3 focus-within:ring-ring/40',
          variant === 'rail' && 'hidden xl:flex',
        )}
      >
        <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search rooms…"
          aria-label="Search public rooms"
          className="h-full min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
        />
      </form>
    </>
  )
}

function YourRooms({ variant, onNavigate }: { variant: Variant; onNavigate?: () => void }) {
  const active = useRoomStore((s) => (s.active && !s.exitReason ? s.active : null))
  const room = useRoomStore((s) => s.room)
  const playing = useRoomStore((s) => s.room?.playbackStatus === 'playing')
  const recent = useRecentRooms((s) => s.rooms)
  const now = useNow(60_000)
  const others = recent.filter((r) => r.slug !== active?.slug && now - r.visitedAt < RECENT_ROOM_TTL_MS).slice(0, 4)

  return (
    <div>
      <SectionTitle variant={variant}>Your rooms</SectionTitle>
      <ul className="flex flex-col gap-0.5">
        {active && room && room.slug === active.slug && (
          <li>
            <NavLink to={`/r/${room.slug}`} onClick={onNavigate} className={({ isActive }) => itemCls(isActive, variant)} title={room.name}>
              <span className="flex size-4.5 shrink-0 items-center justify-center text-brand">
                <Equalizer playing={playing} className="h-3.5" />
              </span>
              <span className={cn('min-w-0 flex-1 truncate', labelCls(variant))}>{room.name}</span>
              <span className={cn('size-1.5 shrink-0 rounded-full bg-live', variant === 'rail' && 'hidden xl:block')} aria-label="Listening now" />
            </NavLink>
          </li>
        )}
        {others.map((r) => {
          const Icon = r.visibility === 'private' ? Lock : Globe
          return (
            <li key={r.slug}>
              <NavLink to={`/r/${r.slug}`} onClick={onNavigate} className={({ isActive }) => itemCls(isActive, variant)} title={r.name}>
                <Icon className="size-4.5 shrink-0 text-muted-foreground" aria-hidden />
                <span className={cn('min-w-0 flex-1 truncate', labelCls(variant))}>{r.name}</span>
              </NavLink>
            </li>
          )
        })}
      </ul>
      {!active && others.length === 0 && (
        <p className={cn('px-3 text-xs leading-relaxed text-muted-foreground', variant === 'rail' && 'hidden xl:block')}>
          Rooms you join show up here.
        </p>
      )}
    </div>
  )
}

function Identity({ variant }: { variant: Variant }) {
  const nickname = useIdentityStore((s) => s.nickname)
  const userId = useSessionStore((s) => s.userId)
  if (!nickname) return null
  return (
    <div className={cn('flex items-center gap-3 rounded-2xl bg-white/[0.05] p-2.5', variant === 'rail' && 'max-xl:justify-center max-xl:bg-transparent max-xl:p-0')}>
      <Avatar name={nickname} seed={userId ?? nickname} size="md" />
      <div className={cn('min-w-0', labelCls(variant))}>
        <p className="text-[0.7rem] text-muted-foreground">Listening as</p>
        <p className="truncate text-sm font-semibold">{nickname}</p>
      </div>
    </div>
  )
}

export function SidebarContent({ variant = 'rail', onNavigate }: { variant?: Variant; onNavigate?: () => void }) {
  return (
    <div className={cn('flex h-full flex-col gap-6 py-6', variant === 'rail' ? 'px-3 xl:px-4' : 'px-4')}>
      <div className={cn('px-1', variant === 'rail' && 'max-xl:flex max-xl:justify-center max-xl:px-0')}>
        {variant === 'rail' ? (
          <>
            <Link to="/" className="xl:hidden" aria-label="Listen Together home">
              <LogoMark className="size-9" />
            </Link>
            <Logo className="hidden xl:inline-flex" />
          </>
        ) : (
          <Logo />
        )}
      </div>

      <SearchBox variant={variant} onNavigate={onNavigate} />

      <nav aria-label="Menu">
        <SectionTitle variant={variant}>Menu</SectionTitle>
        <ul className="flex flex-col gap-0.5">
          {MENU.map(({ to, label, icon: Icon, end }) => (
            <li key={to}>
              <NavLink to={to} end={end} onClick={onNavigate} className={({ isActive }) => itemCls(isActive, variant)} title={label}>
                <Icon className="size-4.5 shrink-0" aria-hidden />
                <span className={labelCls(variant)}>{label}</span>
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      <YourRooms variant={variant} onNavigate={onNavigate} />

      <div className="mt-auto">
        <Identity variant={variant} />
      </div>
    </div>
  )
}
