// The floating glass bar at the bottom of the window while you're in a room:
// what's playing, transport controls (host, or anyone the host allows) and
// your own volume. The video itself is never covered by it.

import { useNavigate } from 'react-router'
import { Headphones, Loader2, Pause, Play, RotateCcw, RotateCw, SkipBack, SkipForward, Volume1, Volume2, VolumeX, X } from 'lucide-react'
import { toast } from 'sonner'
import { TrackArt } from '@/components/common/Art'
import { Slider } from '@/components/ui/slider'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { leaveRoom } from '@/features/participants/api'
import { formatDuration } from '@/lib/format'
import { cn } from '@/lib/utils'
import { usePlayerPrefs } from '@/stores/player-store'
import { usePlayerRuntime } from '@/stores/player-runtime'
import { selectCanControl, selectCanSkip, useRoomStore } from '@/stores/room-store'

function BarButton({
  label,
  disabledReason,
  className,
  children,
  ...props
}: React.ComponentProps<'button'> & { label: string; disabledReason?: string }) {
  const button = (
    <button
      type="button"
      aria-label={label}
      className={cn(
        'flex size-9 items-center justify-center rounded-full text-foreground/85 transition-colors hover:bg-white/10 hover:text-foreground disabled:opacity-35 disabled:hover:bg-transparent',
        className,
      )}
      {...props}
    >
      {children}
    </button>
  )
  if (!props.disabled || !disabledReason) return button
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span tabIndex={0} className="rounded-full">
          {button}
        </span>
      </TooltipTrigger>
      <TooltipContent>{disabledReason}</TooltipContent>
    </Tooltip>
  )
}

export function VolumeControl({ className }: { className?: string }) {
  const volume = usePlayerPrefs((s) => s.volume)
  const muted = usePlayerPrefs((s) => s.muted)
  const setVolume = usePlayerPrefs((s) => s.setVolume)
  const setMuted = usePlayerPrefs((s) => s.setMuted)
  const effective = muted ? 0 : volume
  const Icon = effective === 0 ? VolumeX : effective < 50 ? Volume1 : Volume2
  return (
    <div className={cn('flex items-center gap-2', className)}>
      <BarButton
        label={muted ? 'Unmute' : 'Mute'}
        onClick={() => {
          if (muted && volume === 0) setVolume(60)
          setMuted(!muted)
        }}
      >
        <Icon className="size-4.5" />
      </BarButton>
      <Slider
        value={[effective]}
        max={100}
        step={1}
        onValueChange={([v]) => {
          setVolume(v)
          setMuted(v === 0)
        }}
        aria-label="Volume on this device"
        className="w-24 [&_[data-slot=slider-range]]:bg-white [&_[data-slot=slider-thumb]]:size-3 [&_[data-slot=slider-thumb]]:border-0 [&_[data-slot=slider-thumb]]:bg-white [&_[data-slot=slider-track]]:h-1 [&_[data-slot=slider-track]]:bg-white/20"
      />
    </div>
  )
}

function useBarState() {
  const room = useRoomStore((s) => s.room)
  const current = useRoomStore((s) => s.queue.find((q) => q.id === s.room?.currentItemId) ?? null)
  const status = usePlayerRuntime((s) => s.status)
  const idle = !room || room.playbackStatus === 'idle' || !room.currentVideoId
  return { room, current: idle ? null : current, status, idle }
}

function leave(roomId: string, name: string) {
  useRoomStore.getState().setExitReason('left')
  leaveRoom(roomId).catch(() => undefined)
  toast(`You left ${name}`)
}

function PlayToggle({ size = 'md' }: { size?: 'md' | 'lg' }) {
  const playing = useRoomStore((s) => s.room?.playbackStatus === 'playing')
  const idle = useRoomStore((s) => s.room?.playbackStatus === 'idle' || !s.room?.currentVideoId)
  const canControl = useRoomStore(selectCanControl)
  const busy = usePlayerRuntime((s) => s.busy)
  const actions = usePlayerRuntime((s) => s.actions)
  return (
    <BarButton
      label={playing ? 'Pause' : 'Play'}
      disabled={!canControl || idle}
      disabledReason={canControl ? undefined : 'Only the host controls playback'}
      onClick={() => actions?.togglePlay()}
      className={cn('bg-white text-ink hover:bg-white/90 hover:text-ink', size === 'lg' ? 'size-11' : 'size-10')}
    >
      {busy ? (
        <Loader2 className="size-5 animate-spin" />
      ) : playing ? (
        <Pause className="size-4.5 fill-current" />
      ) : (
        <Play className="ml-0.5 size-4.5 fill-current" />
      )}
    </BarButton>
  )
}

function Progress() {
  const position = usePlayerRuntime((s) => s.position)
  const duration = usePlayerRuntime((s) => s.duration)
  const pct = duration > 0 ? Math.min(100, (position / duration) * 100) : 0
  return (
    <span className="pointer-events-none absolute inset-x-7 bottom-0 h-[2px] overflow-hidden rounded-full bg-white/10" aria-hidden>
      <span className="block h-full rounded-full bg-white/70 transition-[width] duration-300" style={{ width: `${pct}%` }} />
    </span>
  )
}

function Time() {
  const position = usePlayerRuntime((s) => s.position)
  const duration = usePlayerRuntime((s) => s.duration)
  return (
    <span className="text-xs whitespace-nowrap text-muted-foreground tabular-nums">
      {formatDuration(position)} / {duration > 0 ? formatDuration(duration) : '--:--'}
    </span>
  )
}

export function NowPlayingBar() {
  const navigate = useNavigate()
  const { room, current, status, idle } = useBarState()
  const canControl = useRoomStore(selectCanControl)
  const canSkip = useRoomStore(selectCanSkip)
  const queueLength = useRoomStore((s) => s.queue.length)
  const actions = usePlayerRuntime((s) => s.actions)
  if (!room) return null

  const hostReason = canControl ? undefined : 'Only the host controls playback'
  const skipReason = canSkip ? undefined : 'The host controls skipping'
  const subtitle = idle ? 'Nothing playing yet' : `${current?.artist ?? 'YouTube'} · ${room.name}`

  return (
    <div role="region" aria-label="Now playing" className="glass-bar relative flex h-[4.25rem] w-full items-center gap-3 rounded-[1.6rem] border border-white/[0.12] pr-3 pl-2.5">
      {/* Track */}
      <button
        type="button"
        onClick={() => navigate(`/r/${room.slug}`)}
        className="flex min-w-0 flex-1 basis-0 items-center gap-3 rounded-2xl text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        aria-label={`Open ${room.name}`}
      >
        <TrackArt seed={current?.id ?? room.id} thumbnailUrl={current?.thumbnailUrl} className="size-12 shrink-0 rounded-xl" />
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold">{current ? current.title : room.name}</span>
          <span className="block truncate text-xs text-muted-foreground">{subtitle}</span>
        </span>
      </button>

      {/* Transport */}
      <div className="flex shrink-0 items-center gap-1.5">
        {status === 'blocked' ? (
          <button
            type="button"
            onClick={() => actions?.resume()}
            className="flex h-10 items-center gap-2 rounded-full bg-white px-4 text-sm font-semibold text-ink"
          >
            <Headphones className="size-4" aria-hidden />
            Tap to listen
          </button>
        ) : (
          <>
            <BarButton label="Back 10 seconds" disabled={!canControl || idle} disabledReason={hostReason} onClick={() => actions?.seekBy(-10)} className="max-xl:hidden">
              <RotateCcw className="size-4" />
            </BarButton>
            <BarButton label="Previous track" disabled={!canSkip || queueLength === 0} disabledReason={skipReason} onClick={() => actions?.previous()}>
              <SkipBack className="size-4.5 fill-current" />
            </BarButton>
            <PlayToggle />
            <BarButton label="Next track" disabled={!canSkip || queueLength === 0} disabledReason={skipReason} onClick={() => actions?.next()}>
              <SkipForward className="size-4.5 fill-current" />
            </BarButton>
            <BarButton label="Forward 10 seconds" disabled={!canControl || idle} disabledReason={hostReason} onClick={() => actions?.seekBy(10)} className="max-xl:hidden">
              <RotateCw className="size-4" />
            </BarButton>
          </>
        )}
      </div>

      {/* Time, volume, leave */}
      <div className="flex min-w-0 flex-1 basis-0 items-center justify-end gap-3">
        {!idle && (
          <span className="max-md:hidden">
            <Time />
          </span>
        )}
        <VolumeControl className="max-xl:[&_[data-slot=slider]]:hidden" />
        <BarButton label="Leave room" onClick={() => leave(room.id, room.name)} className="text-muted-foreground">
          <X className="size-4.5" />
        </BarButton>
      </div>
      {!idle && <Progress />}
    </div>
  )
}

/** Phone version: track, one main action, leave. */
export function NowPlayingBarCompact() {
  const navigate = useNavigate()
  const { room, current, status, idle } = useBarState()
  const canControl = useRoomStore(selectCanControl)
  const muted = usePlayerPrefs((s) => s.muted)
  const actions = usePlayerRuntime((s) => s.actions)
  if (!room) return null
  return (
    <div role="region" aria-label="Now playing" className="glass-bar relative flex h-16 w-full items-center gap-2 rounded-[1.4rem] border border-white/[0.12] pr-1.5 pl-2">
      <button type="button" onClick={() => navigate(`/r/${room.slug}`)} className="flex min-w-0 flex-1 items-center gap-3 text-left" aria-label={`Open ${room.name}`}>
        <TrackArt seed={current?.id ?? room.id} thumbnailUrl={current?.thumbnailUrl} className="size-11 shrink-0 rounded-xl" />
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold">{current ? current.title : room.name}</span>
          <span className="flex items-center gap-1.5 truncate text-xs text-muted-foreground">
            <span className={cn('size-1.5 shrink-0 rounded-full', status === 'playing' ? 'bg-live' : 'bg-warn')} aria-hidden />
            <span className="truncate">{idle ? 'Nothing playing' : room.name}</span>
          </span>
        </span>
      </button>
      {status === 'blocked' ? (
        <BarButton label="Listen in sync" onClick={() => actions?.resume()} className="size-10 bg-white text-ink hover:bg-white/90 hover:text-ink">
          <Play className="ml-0.5 size-4.5 fill-current" />
        </BarButton>
      ) : canControl ? (
        <PlayToggle />
      ) : (
        <BarButton label={muted ? 'Unmute' : 'Mute'} onClick={() => actions?.toggleMute()} className="size-10">
          {muted ? <VolumeX className="size-5" /> : <Volume2 className="size-5" />}
        </BarButton>
      )}
      <BarButton label="Leave room" onClick={() => leave(room.id, room.name)} className="size-10 text-muted-foreground">
        <X className="size-5" />
      </BarButton>
      {!idle && <Progress />}
    </div>
  )
}
