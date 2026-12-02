import { useEffect, useRef } from 'react'
import { Link, Outlet, useLocation } from 'react-router'
import { MessageCircle, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { NowPlayingBar, NowPlayingBarCompact } from '@/features/session/NowPlayingBar'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { BRAND_NAME, LICENSE_URL, REPO_URL } from '@/lib/constants'
import { cn } from '@/lib/utils'
import { useRoomStore } from '@/stores/room-store'
import { useShellStore } from '@/stores/shell-store'
import { BackendNotice } from './BackendNotice'
import { BottomNav } from './BottomNav'
import { Logo } from './Logo'
import { LiveNowPanel, NowPlayingPanel } from './RightPanel'

const ROOM_PATH = /^\/r\/[^/]+\/?$/

/** Phones and tablets: the logo and a search shortcut (the bottom nav does the rest). */
function MobileHeader() {
  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-white/[0.06] px-4 lg:hidden">
      <Logo />
      <Button asChild variant="ghost" size="icon-lg" className="rounded-full" aria-label="Search rooms">
        <Link to="/explore">
          <Search className="size-5" />
        </Link>
      </Button>
    </header>
  )
}

function SiteFooter() {
  return (
    <footer className="mt-auto flex flex-wrap items-center gap-x-5 gap-y-2 px-5 pt-10 pb-6 text-xs text-subtle sm:px-8">
      <span>{BRAND_NAME} — Listen Together. Playback powered by the YouTube IFrame Player. No accounts, ever.</span>
      <a href={REPO_URL} target="_blank" rel="noreferrer" className="hover:text-foreground">
        Open Source
      </a>
      <a href={LICENSE_URL} target="_blank" rel="noreferrer" className="hover:text-foreground">
        MIT License
      </a>
      <a href="https://www.youtube.com/t/terms" target="_blank" rel="noreferrer" className="hover:text-foreground">
        YouTube Terms
      </a>
      <a href="https://policies.google.com/privacy" target="_blank" rel="noreferrer" className="hover:text-foreground">
        Google Privacy Policy
      </a>
    </footer>
  )
}

/** Right column. The room page portals its chat in; other pages get a default. */
function RightColumn({ onRoomPage }: { onRoomPage: boolean }) {
  const wide = useMediaQuery('(min-width: 1280px)')
  const inSession = useRoomStore((s) => Boolean(s.active && s.room && !s.exitReason))
  const setRightPanel = useShellStore((s) => s.setRightPanel)
  if (onRoomPage) {
    return (
      <aside
        ref={setRightPanel}
        aria-label="Room chat and people"
        className="group/rp glass-panel m-3 ml-0 hidden w-[20rem] shrink-0 flex-col overflow-hidden rounded-[1.6rem] lg:flex xl:w-[21.5rem]"
      >
        {/* Until the room page fills this column (it portals chat in). */}
        <div className="m-auto flex max-w-[14rem] flex-col items-center gap-3 p-6 text-center text-sm text-muted-foreground group-has-[[data-room-panel]]/rp:hidden">
          <MessageCircle className="size-6 text-subtle" aria-hidden />
          Chat and people show up here once you’re in the room.
        </div>
      </aside>
    )
  }
  // Only mount the content when the column is visible: it may hold the video.
  if (!wide) return null
  return (
    <aside className="glass-panel scroll-thin m-3 ml-0 flex w-[20rem] shrink-0 flex-col overflow-y-auto rounded-[1.6rem]">
      {inSession ? <NowPlayingPanel /> : <LiveNowPanel />}
    </aside>
  )
}

export function AppShell() {
  const { pathname, hash } = useLocation()
  const mainRef = useRef<HTMLElement>(null)
  const desktop = useMediaQuery('(min-width: 1024px)')
  const onRoomPage = ROOM_PATH.test(pathname)
  const inSession = useRoomStore((s) => Boolean(s.active && s.room && !s.exitReason))
  // On phones the room page has its own player controls.
  const showBar = inSession && (desktop || !onRoomPage)

  // The main panel scrolls, not the window: reset it on navigation.
  useEffect(() => {
    const main = mainRef.current
    if (!main) return
    if (hash) {
      const el = document.getElementById(decodeURIComponent(hash.slice(1)))
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' })
        return
      }
    }
    main.scrollTo({ top: 0 })
  }, [pathname, hash])

  return (
    // The window fills the whole screen; navigation runs along the bottom.
    <div className="glass relative flex h-dvh flex-col overflow-hidden">
      <div className="flex min-h-0 flex-1">
        <div className="flex min-w-0 flex-1 flex-col">
          {!onRoomPage && <MobileHeader />}
          <main
            ref={mainRef}
            data-player-clip
            className={cn('scroll-thin flex min-h-0 flex-1 flex-col', onRoomPage && !desktop ? 'overflow-hidden' : 'overflow-y-auto')}
          >
            <BackendNotice />
            <Outlet />
            {!onRoomPage && <SiteFooter />}
          </main>
          {showBar && (
            <div className="shrink-0 px-2 pt-1 lg:px-5">
              <div className="mx-auto max-w-[56rem]">{desktop ? <NowPlayingBar /> : <NowPlayingBarCompact />}</div>
            </div>
          )}
        </div>

        <RightColumn onRoomPage={onRoomPage} />
      </div>

      <BottomNav />
    </div>
  )
}
