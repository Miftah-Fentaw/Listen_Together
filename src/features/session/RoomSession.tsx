// The listening session for the active room lives here, at the app root:
// realtime subscription, snapshot, heartbeat and the single YouTube player.
//
// The player is one DOM node for the whole session (moving an iframe in the
// DOM reloads it). It is positioned exactly over whichever <PlayerSlot> is on
// screen (the room page, or the "Now playing" panel); without one it floats
// above the player bar. Per YouTube's policies the video stays visible while
// it plays, at 200 px or taller, with nothing drawn over it.

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router'
import { toast } from 'sonner'
import { loadRoomSnapshot } from '@/features/rooms/api'
import { useRoomConnection } from '@/features/rooms/useRoomConnection'
import { APP_NAME, BRAND_NAME } from '@/lib/constants'
import { cn } from '@/lib/utils'
import { usePlayerRuntime, usePlayerSlot } from '@/stores/player-runtime'
import { useRecentRooms } from '@/stores/recent-rooms'
import { useRoomStore } from '@/stores/room-store'
import { usePlayerEngine } from './usePlayerEngine'

export function RoomSessionHost() {
  const active = useRoomStore((s) => s.active)
  if (!active) return null
  return <ActiveSession key={`${active.roomId}:${active.userId}`} roomId={active.roomId} userId={active.userId} />
}

function ActiveSession({ roomId, userId }: { roomId: string; userId: string }) {
  const exitReason = useRoomStore((s) => s.exitReason)
  const roomName = useRoomStore((s) => s.room?.name)

  // Initial snapshot; realtime keeps it fresh afterwards.
  useEffect(() => {
    let cancelled = false
    loadRoomSnapshot(roomId)
      .then((snapshot) => {
        if (cancelled) return
        if (!snapshot) useRoomStore.getState().setExitReason('closed')
        else useRoomStore.getState().hydrate(snapshot)
      })
      .catch(() => {
        if (!cancelled) toast.error('Could not load the room', { description: 'Retrying when the connection recovers.' })
      })
    return () => {
      cancelled = true
      usePlayerRuntime.getState().reset()
      document.title = `${BRAND_NAME} — ${APP_NAME}`
    }
  }, [roomId])

  useRoomConnection(roomId, userId)

  // "My rooms" page: remember this one; forget it once it's gone.
  const recentSlug = useRoomStore((s) => s.room?.slug)
  const recentVisibility = useRoomStore((s) => s.room?.visibility)
  useEffect(() => {
    if (recentSlug && roomName && recentVisibility) useRecentRooms.getState().remember({ slug: recentSlug, name: roomName, visibility: recentVisibility })
  }, [recentSlug, roomName, recentVisibility])

  // Leaving, or losing the room while browsing elsewhere, ends the session.
  // On the room page itself the page shows the exit screen instead. (Check the
  // URL, not the player slot: the exit screen has already removed the slot by
  // the time this runs.)
  const { pathname } = useLocation()
  const slug = useRoomStore((s) => s.active?.slug)
  const onRoomPage = slug != null && pathname === `/r/${slug}`
  useEffect(() => {
    if (!exitReason) return
    const store = useRoomStore.getState()
    // Left, closed, removed: its link on My rooms would lead nowhere useful.
    const gone = store.room?.slug ?? store.active?.slug
    if (gone) useRecentRooms.getState().forget(gone)
    if (exitReason === 'left') {
      store.endSession()
      return
    }
    if (onRoomPage) return
    const name = roomName ?? 'the room'
    if (exitReason === 'closed') toast(`${name} has closed`, { description: 'The host ended the room, or it timed out.' })
    else if (exitReason === 'kicked') toast.error(`You were removed from ${name}`)
    else toast(`You left ${name}`, { description: 'You were away for a while. Rejoin from Explore.' })
    store.endSession()
  }, [exitReason, roomName, onRoomPage])

  // Once the room is gone (closed, removed), stop the player right away; the
  // room page shows the exit screen and no mini-player should linger.
  if (exitReason) return null
  return <FloatingPlayer />
}

function FloatingPlayer() {
  const containerRef = useRef<HTMLDivElement>(null)
  // State, not a ref: the container only exists once the room has loaded, and
  // the player must be created at that moment.
  const [hostEl, setHostEl] = useState<HTMLDivElement | null>(null)
  const slot = usePlayerSlot((s) => s.slot)
  const { status, isIdle } = usePlayerEngine(hostEl)

  const room = useRoomStore((s) => s.room)
  const current = useRoomStore((s) => s.queue.find((q) => q.id === s.room?.currentItemId) ?? null)

  // Track the slot every frame (layout changes, panels opening…).
  useLayoutEffect(() => {
    const el = containerRef.current
    if (!el || !slot) return
    // If the slot sits in a scrolling column, clip the video to that column.
    const clipper = slot.closest<HTMLElement>('[data-player-clip]')
    let raf = 0
    let last = ''
    const tick = () => {
      const r = slot.getBoundingClientRect()
      const c = clipper?.getBoundingClientRect()
      const key = `${r.left}|${r.top}|${r.width}|${r.height}|${c?.top}|${c?.bottom}`
      if (key !== last) {
        last = key
        el.style.left = `${r.left}px`
        el.style.top = `${r.top}px`
        el.style.width = `${r.width}px`
        el.style.height = `${r.height}px`
        el.style.borderRadius = getComputedStyle(slot).borderRadius
        if (c) {
          const top = Math.max(0, c.top - r.top)
          const bottom = Math.max(0, r.bottom - c.bottom)
          el.style.clipPath = top || bottom ? `inset(${top}px 0 ${bottom}px 0)` : ''
        }
      }
      raf = requestAnimationFrame(tick)
    }
    tick()
    return () => {
      cancelAnimationFrame(raf)
      for (const prop of ['left', 'top', 'width', 'height', 'borderRadius', 'clipPath'] as const) el.style[prop] = ''
    }
  }, [slot])

  // Tab title shows what's on.
  useEffect(() => {
    if (!room) return
    document.title = current && !isIdle ? `${status === 'playing' ? '▶ ' : ''}${current.title} · ${room.name}` : room.name
  }, [current, isIdle, status, room])

  const hideVideo = isIdle || status === 'unavailable'
  const inSlot = Boolean(slot)

  if (!room) return null

  // No slot on screen (narrow windows, phones): the video floats just above
  // the player bar (which sits on the bottom nav), which carries the controls. Never covered, ≥ 200 px tall.
  return (
    <div
      ref={containerRef}
      className={cn(
        'fixed overflow-hidden bg-black',
        inSlot
          ? 'z-20'
          : 'inset-x-2 bottom-[calc(var(--nav-h)+4.75rem+env(safe-area-inset-bottom))] z-40 mx-auto aspect-video min-h-[200px] max-w-[24rem] rounded-2xl border border-white/15 shadow-[0_24px_60px_-20px_rgb(0_0_0/0.8)] lg:right-8 lg:bottom-[calc(var(--nav-h)+5.75rem+env(safe-area-inset-bottom))] lg:left-auto lg:mx-0 lg:w-[22rem]',
        hideVideo && 'invisible',
      )}
      aria-label={inSlot ? undefined : 'Video player'}
    >
      {/* Stable wrapper: the YouTube iframe must never be re-parented. */}
      <div className="absolute inset-0">
        <div ref={setHostEl} className="absolute inset-0 [&>iframe]:size-full" />
      </div>
    </div>
  )
}

/** Placeholder on the room page that the floating video covers exactly. */
export function PlayerSlot({ className, children }: { className?: string; children?: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const setSlot = usePlayerSlot((s) => s.setSlot)
  useLayoutEffect(() => {
    const el = ref.current
    setSlot(el)
    return () => {
      // Another slot may already have taken over during the same commit.
      if (usePlayerSlot.getState().slot === el) setSlot(null)
    }
  }, [setSlot])
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  )
}
