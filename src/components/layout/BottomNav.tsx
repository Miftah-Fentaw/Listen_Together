import { Link, useLocation } from 'react-router'
import { AudioLines, House, Plus, Radio, Ticket, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

interface Item {
  to: string
  label: string
  icon: LucideIcon
  /** Which pages count as this item. */
  match: (pathname: string) => boolean
}

const READY = /^\/r\/[^/]+\/ready\/?$/

/** Always five, so nothing shifts: Home in the middle, two on each side. */
const ITEMS: Item[] = [
  { to: '/explore', label: 'Live', icon: Radio, match: (p) => p.startsWith('/explore') },
  { to: '/create', label: 'Create', icon: Plus, match: (p) => p.startsWith('/create') || READY.test(p) },
  { to: '/', label: 'Home', icon: House, match: (p) => p === '/' },
  { to: '/join', label: 'Join', icon: Ticket, match: (p) => p.startsWith('/join') || p.startsWith('/j/') },
  { to: '/rooms', label: 'My rooms', icon: AudioLines, match: (p) => p.startsWith('/rooms') || (p.startsWith('/r/') && !READY.test(p)) },
]

/**
 * The app's navigation on every screen size: a bare row of big icons with their
 * names, spread across the full width of the window. The current page is about
 * twice the size and plain white; the others are grey. Sizes: --nav-* in globals.css.
 */
export function BottomNav() {
  const { pathname } = useLocation()
  return (
    <nav aria-label="Main" className="shrink-0 pb-[env(safe-area-inset-bottom)]">
      <ul className="grid h-(--nav-h) grid-cols-5">
        {ITEMS.map(({ to, label, icon: Icon, match }) => {
          const active = match(pathname)
          return (
            <li key={to} className="min-w-0">
              <Link
                to={to}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex h-full flex-col items-center justify-center gap-1 rounded-2xl transition-colors duration-200 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset',
                  active ? 'text-white' : 'text-neutral-400 hover:text-neutral-200',
                )}
              >
                {/* As tall as the active icon, so the names stay on one line and
                    the active one rises above the rest. */}
                <span className="flex h-(--nav-icon-active) items-end justify-center">
                  <Icon
                    aria-hidden
                    strokeWidth={active ? 2.25 : 2}
                    className={cn(
                      'shrink-0 transition-[width,height] duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)]',
                      active ? 'size-(--nav-icon-active)' : 'mb-0.5 size-(--nav-icon)',
                    )}
                  />
                </span>
                <span
                  className={cn(
                    'flex h-5 items-center leading-none whitespace-nowrap nav-lg:h-7',
                    active ? 'text-[clamp(0.8rem,3.6vw,0.95rem)] font-extrabold nav-lg:text-2xl' : 'text-xs font-medium nav-lg:text-base',
                  )}
                >
                  {label}
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
