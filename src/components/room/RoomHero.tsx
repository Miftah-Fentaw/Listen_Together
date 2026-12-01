import { useState } from 'react'
import { AlertTriangle, BadgeCheck, Headphones, ListPlus, Loader2, Lock, Pause, Play, RefreshCw } from 'lucide-react'
import { Art } from '@/components/common/Art'
import { Equalizer } from '@/components/common/Equalizer'
import { Slider } from '@/components/ui/slider'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { PlayerSlot } from '@/features/session/RoomSession'
import { formatDuration } from '@/lib/format'
import { cn } from '@/lib/utils'
import { usePlayerRuntime } from '@/stores/player-runtime'
import { selectCanControl, selectCanQueue, selectCanSkip, selectOnlineCount, useRoomStore } from '@/stores/room-store'

export function SeekBar({ canSeek, className }: { canSeek: boolean; className?: string }) {
  const position = usePlayerRuntime((s) => s.position)
  const duration = usePlayerRuntime((s) => s.duration)
  const seek = usePlayerRuntime((s) => s.actions?.seek)
  const [dragging, setDragging] = useState<number | null>(null)
  const value = dragging ?? position
  const max = Math.max(duration, 1)
  return (
    <div className={cn('flex items-center gap-3 text-xs text-muted-foreground tabular-nums', className)}>
      <span className="w-10 text-right">{formatDuration(value)}</span>
      <Slider
        value={[duration > 0 ? Math.min(value, max) : 0]}
        max={max}
        step={0.5}
        disabled={!canSeek || duration <= 0}
        onValueChange={([v]) => setDragging(v)}
        onValueCommit={([v]) => {
          setDragging(null)
          seek?.(v)
        }}
        aria-label="Seek"
        aria-valuetext={`${formatDuration(value)} of ${formatDuration(duration)}`}
        className={cn(
          'flex-1 py-1 [&_[data-slot=slider-range]]:bg-white [&_[data-slot=slider-thumb]]:size-3 [&_[data-slot=slider-thumb]]:border-0 [&_[data-slot=slider-thumb]]:bg-white [&_[data-slot=slider-track]]:h-1 [&_[data-slot=slider-track]]:bg-white/15',
          !canSeek && 'disabled:opacity-100 [&_[data-slot=slider-thumb]]:hidden',
        )}
      />
      <span className="w-10">{duration > 0 ? formatDuration(duration) : '--:--'}</span>
    </div>
  )
}

export function SyncBadge() {
  const status = usePlayerRuntime((s) => s.status)
  const drift = usePlayerRuntime((s) => s.driftMs)
  if (status === 'playing')
    return (
      <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-live/12 px-3 text-xs font-semibold text-live">
        <span className="size-1.5 rounded-full bg-live" aria-hidden />
        In sync{drift != null ? ` · ${drift} ms` : ''}
      </span>
    )
  const label = { paused: 'Paused', idle: 'Nothing playing', buffering: 'Buffering…', loading: 'Loading…', blocked: 'Tap to listen', unavailable: 'Player unavailable', error: 'Skipping…' }[status]
  return (
    <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-white/[0.08] px-3 text-xs font-semibold text-muted-foreground">
      <span className={cn('size-1.5 rounded-full', status === 'paused' || status === 'idle' ? 'bg-subtle' : 'bg-warn')} aria-hidden />
      {label}
    </span>
  )
}

/**
 * Desktop room hero: room identity and the big play button on the left, the
 * YouTube video on the right (nothing is ever drawn over the video itself).
 */
export function RoomHero({ onAddTrack }: { onAddTrack: () => void }) {
  const room = useRoomStore((s) => s.room)!
  const current = useRoomStore((s) => s.queue.find((q) => q.id === s.room?.currentItemId) ?? null)
  const queueLength = useRoomStore((s) => s.queue.length)
  const online = useRoomStore(selectOnlineCount)
  const hostName = useRoomStore((s) => s.participants.find((p) => p.role === 'host')?.nickname)
  const canControl = useRoomStore(selectCanControl)
  const canSkip = useRoomStore(selectCanSkip)
  const canQueue = useRoomStore(selectCanQueue)
  const status = usePlayerRuntime((s) => s.status)
  const busy = usePlayerRuntime((s) => s.busy)
  const errorMessage = usePlayerRuntime((s) => s.errorMessage)
  const actions = usePlayerRuntime((s) => s.actions)

  const idle = room.playbackStatus === 'idle' || !room.currentVideoId
  const playing = room.playbackStatus === 'playing'
  const isPrivate = room.visibility === 'private'

  const playButton = (
    <button
      type="button"
      onClick={() => actions?.togglePlay()}
      disabled={!canControl || idle}
      aria-label={playing ? 'Pause for everyone' : 'Play for everyone'}
      className="flex size-12 shrink-0 items-center justify-center rounded-full bg-brand text-brand-foreground shadow-[0_10px_30px_-8px_rgb(91_212_138/0.6)] transition-transform hover:scale-[1.04] disabled:opacity-40 disabled:hover:scale-100"
    >
      {busy ? <Loader2 className="size-5 animate-spin" /> : playing ? <Pause className="size-5 fill-current" /> : <Play className="ml-0.5 size-5 fill-current" />}
    </button>
  )

  return (
    <section aria-label="Now playing" className="hero-ink overflow-hidden rounded-[1.75rem] border border-white/[0.07] shadow-[0_30px_60px_-30px_rgb(0_0_0/0.8)]">
      <div className="grid gap-5 p-4 sm:p-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] xl:items-center">
        <div className="order-2 flex min-w-0 flex-col gap-3 px-1 xl:order-1 xl:py-3 xl:pl-3">
          <p className="flex items-center gap-2 text-sm text-foreground/85">
            {isPrivate ? <Lock className="size-4" aria-hidden /> : <BadgeCheck className="size-5 fill-info text-ink" aria-hidden />}
            {isPrivate ? 'Private room' : 'Public room'}
          </p>
          <h1 className="line-clamp-2 text-3xl leading-[1.05] font-bold tracking-[-0.02em] break-words xl:text-[2.6rem]">{room.name}</h1>
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-foreground/80">
            <Headphones className="size-4" aria-hidden />
            <span className="tabular-nums">{online} listening</span>
            {hostName && (
              <>
                <span className="text-subtle" aria-hidden>
                  ·
                </span>
                <span className="truncate">Hosted by {hostName}</span>
              </>
            )}
          </p>
          <p className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
            {current && !idle ? (
              <>
                <Equalizer playing={playing && status === 'playing'} className="h-3 shrink-0 text-brand" />
                <span className="truncate">
                  <span className="text-foreground">{current.title}</span>
                  {current.artist ? ` · ${current.artist}` : ''}
                </span>
              </>
            ) : (
              <span className="truncate">{room.description ?? (queueLength ? 'The queue has finished.' : 'Nothing queued yet.')}</span>
            )}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            {status === 'blocked' ? (
              <button type="button" onClick={() => actions?.resume()} className="flex h-12 items-center gap-2 rounded-full bg-brand pr-5 pl-4 font-semibold text-brand-foreground">
                <Headphones className="size-5" aria-hidden />
                Tap to listen in sync
              </button>
            ) : canControl ? (
              playButton
            ) : (
              <Tooltip>
                <TooltipTrigger asChild>
                  <span tabIndex={0} className="rounded-full">
                    {playButton}
                  </span>
                </TooltipTrigger>
                <TooltipContent>Only the host controls playback</TooltipContent>
              </Tooltip>
            )}
            {canQueue && (
              <button
                type="button"
                onClick={onAddTrack}
                className="flex h-10 items-center gap-2 rounded-full border border-white/30 px-4 text-sm font-semibold transition-colors hover:bg-white/10"
              >
                <ListPlus className="size-4" aria-hidden />
                Add a track
              </button>
            )}
            <SyncBadge />
          </div>
        </div>

        <PlayerSlot className="relative order-1 aspect-video min-h-[200px] w-full overflow-hidden rounded-[1.25rem] bg-black xl:order-2">
          {idle && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[radial-gradient(60%_70%_at_50%_45%,rgb(255_255_255/0.08),transparent_70%)] p-6 text-center">
              <Art variant="wave" className="size-16 rounded-2xl shadow-2xl" />
              <p className="text-sm text-muted-foreground">
                {canQueue ? 'Paste a YouTube link to start the music for everyone.' : 'The host will start the music soon.'}
              </p>
            </div>
          )}
          {status === 'unavailable' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
              <AlertTriangle className="size-7 text-warn" aria-hidden />
              <p className="max-w-sm text-sm">{errorMessage}</p>
              <button type="button" onClick={() => actions?.retryPlayer()} className="inline-flex h-9 items-center gap-2 rounded-full bg-white/10 px-4 text-sm font-semibold hover:bg-white/15">
                <RefreshCw className="size-4" aria-hidden />
                Retry
              </button>
            </div>
          )}
        </PlayerSlot>
      </div>

      {!idle && <SeekBar canSeek={canControl} className="px-5 pb-4 xl:px-7" />}

      {status === 'error' && (
        <div className="mx-4 mb-4 flex items-center gap-3 rounded-2xl border border-error/30 bg-error/10 p-3 pl-4">
          <AlertTriangle className="size-5 shrink-0 text-error" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">Video unavailable</p>
            <p className="truncate text-xs text-muted-foreground">
              {errorMessage} {canControl || canSkip ? 'Skipping in 5 s…' : 'Waiting for the host to skip it.'}
            </p>
          </div>
          {(canControl || canSkip) && (
            <button type="button" onClick={() => actions?.next()} className="h-8 shrink-0 rounded-full bg-white/10 px-3.5 text-xs font-semibold hover:bg-white/15">
              Skip now
            </button>
          )}
        </div>
      )}
    </section>
  )
}
