// The listening session for the active room lives here, at the app root:
// realtime subscription, snapshot, heartbeat and the single YouTube player.
//
// The player is one DOM node for the whole session (moving an iframe in the
// DOM reloads it). On the room page it is positioned exactly over the page's
// <PlayerSlot>; anywhere else it docks as the mini-player. Per YouTube's
// policies the video stays visible while it plays, at 200 px or taller.

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { Pause, Play, Volume2, VolumeX, X } from 'lucide-react'
import { toast } from 'sonner'
import { TrackArt } from '@/components/common/Art'
import { leaveRoom } from '@/features/participants/api'
import { loadRoomSnapshot } from '@/features/rooms/api'
import { useRoomConnection } from '@/features/rooms/useRoomConnection'
import { APP_NAME } from '@/lib/constants'
import { cn } from '@/lib/utils'
import { usePlayerPrefs } from '@/stores/player-store'
import { usePlayerRuntime, usePlayerSlot } from '@/stores/player-runtime'
import { selectCanControl, useRoomStore } from '@/stores/room-store'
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
      document.title = APP_NAME
    }
  }, [roomId])

  useRoomConnection(roomId, userId)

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
  const navigate = useNavigate()
  const containerRef = useRef<HTMLDivElement>(null)
  // State, not a ref: the container only exists once the room has loaded, and
  // the player must be created at that moment.
  const [hostEl, setHostEl] = useState<HTMLDivElement | null>(null)
  const slot = usePlayerSlot((s) => s.slot)
  const { status, isIdle } = usePlayerEngine(hostEl)

  const room = useRoomStore((s) => s.room)
  const current = useRoomStore((s) => s.queue.find((q) => q.id === s.room?.currentItemId) ?? null)
  const canControl = useRoomStore(selectCanControl)
  const muted = usePlayerPrefs((s) => s.muted)
  const actions = usePlayerRuntime((s) => s.actions)

  // Track the room page's slot every frame (layout changes, panels opening…).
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

  return (
    <div
      ref={containerRef}
      className={cn(
        'fixed overflow-hidden',
        inSlot
          ? cn('z-20 bg-black', hideVideo && 'invisible')
          : 'inset-x-2 bottom-[max(0.5rem,env(safe-area-inset-bottom))] z-40 mx-auto max-w-[24rem] rounded-2xl border border-white/10 bg-card shadow-[0_20px_60px_-15px_rgb(0_0_0/0.9)] sm:right-4 sm:bottom-4 sm:left-auto sm:mx-0 sm:w-[22.5rem]',
      )}
      aria-label={inSlot ? undefined : 'Mini player'}
    >
      {/* Stable wrapper: the YouTube iframe must never be re-parented. */}
      <div className={cn(inSlot ? 'absolute inset-0' : 'relative aspect-video min-h-[200px] w-full bg-black', !inSlot && hideVideo && 'hidden')}>
        <div ref={setHostEl} className="absolute inset-0 [&>iframe]:size-full" />
      </div>

      {!inSlot && (
        <div className="relative">
          <button
            type="button"
            onClick={() => navigate(`/r/${room.slug}`)}
            className="flex w-full items-center gap-3 p-2.5 pr-24 text-left outline-none focus-visible:bg-white/5"
            aria-label={`Open ${room.name}`}
          >
            <TrackArt seed={current?.id ?? room.id} thumbnailUrl={current?.thumbnailUrl} className="size-11 rounded-lg" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{current && !isIdle ? current.title : room.name}</span>
              <span className="flex items-center gap-1.5 truncate text-xs text-muted-foreground">
                <span
                  className={cn('size-1.5 shrink-0 rounded-full', status === 'playing' ? 'bg-live' : 'bg-amber-400')}
                  aria-hidden
                />
                <span className="truncate">
                  {room.name} · {status === 'playing' ? 'in sync' : status === 'blocked' ? 'tap to listen' : status}
                </span>
              </span>
            </span>
          </button>
          <div className="absolute top-1/2 right-2 flex -translate-y-1/2 items-center gap-1">
            {status === 'blocked' ? (
              <MiniButton label="Listen in sync" onClick={() => actions?.resume()}>
                <Play className="size-5 fill-current" />
              </MiniButton>
            ) : canControl ? (
              <MiniButton label={room.playbackStatus === 'playing' ? 'Pause' : 'Play'} onClick={() => actions?.togglePlay()}>
                {room.playbackStatus === 'playing' ? <Pause className="size-5 fill-current" /> : <Play className="size-5 fill-current" />}
              </MiniButton>
            ) : (
              <MiniButton label={muted ? 'Unmute' : 'Mute'} onClick={() => actions?.toggleMute()}>
                {muted ? <VolumeX className="size-5" /> : <Volume2 className="size-5" />}
              </MiniButton>
            )}
            <MiniButton
              label="Leave room"
              onClick={() => {
                useRoomStore.getState().setExitReason('left')
                leaveRoom(room.id).catch(() => undefined)
                toast(`You left ${room.name}`)
              }}
            >
              <X className="size-5" />
            </MiniButton>
          </div>
          <MiniProgress />
        </div>
      )}
    </div>
  )
}

function MiniProgress() {
  const position = usePlayerRuntime((s) => s.position)
  const duration = usePlayerRuntime((s) => s.duration)
  const pct = duration > 0 ? Math.min(100, (position / duration) * 100) : 0
  return (
    <div className="mx-3 mb-2 h-0.5 overflow-hidden rounded-full bg-white/10">
      <div className="h-full rounded-full bg-brand transition-[width] duration-300" style={{ width: `${pct}%` }} />
    </div>
  )
}

function MiniButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="flex size-10 items-center justify-center rounded-full text-foreground transition-colors hover:bg-white/10"
    >
      {children}
    </button>
  )
}

/** Placeholder on the room page that the floating video covers exactly. */
export function PlayerSlot({ className, children }: { className?: string; children?: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const setSlot = usePlayerSlot((s) => s.setSlot)
  useLayoutEffect(() => {
    setSlot(ref.current)
    return () => setSlot(null)
  }, [setSlot])
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  )
}
