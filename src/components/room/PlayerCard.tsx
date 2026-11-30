import { useState } from 'react'
import {
  AlertTriangle,
  Crown,
  ExternalLink,
  Headphones,
  Link2,
  ListPlus,
  Loader2,
  MoreHorizontal,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  RotateCw,
  SkipBack,
  SkipForward,
  Volume1,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { toast } from 'sonner'
import { Art } from '@/components/common/Art'
import { LivePill, SyncPill } from '@/components/common/Pills'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Slider } from '@/components/ui/slider'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { PlayerSlot } from '@/features/session/RoomSession'
import { useCopy } from '@/hooks/useCopy'
import { formatDuration } from '@/lib/format'
import { watchUrl } from '@/lib/youtube/parse'
import { cn } from '@/lib/utils'
import { usePlayerPrefs } from '@/stores/player-store'
import { usePlayerRuntime } from '@/stores/player-runtime'
import { selectCanControl, selectCanQueue, selectCanSkip, useRoomStore } from '@/stores/room-store'

function ControlButton({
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
      className={cn('flex items-center justify-center rounded-full transition-colors disabled:opacity-35', className)}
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

function SeekButton({
  direction,
  ...props
}: { direction: 'back' | 'forward' } & Omit<React.ComponentProps<'button'>, 'dir'> & { disabledReason?: string }) {
  const Icon = direction === 'back' ? RotateCcw : RotateCw
  return (
    <ControlButton label={direction === 'back' ? 'Back 10 seconds' : 'Forward 10 seconds'} className="flex-col gap-0.5 text-muted-foreground hover:text-foreground" {...props}>
      <Icon className="size-5" />
      <span className="text-[0.6rem] text-subtle">10s</span>
    </ControlButton>
  )
}

function Volume() {
  const volume = usePlayerPrefs((s) => s.volume)
  const muted = usePlayerPrefs((s) => s.muted)
  const setVolume = usePlayerPrefs((s) => s.setVolume)
  const setMuted = usePlayerPrefs((s) => s.setMuted)
  const effective = muted ? 0 : volume
  const Icon = effective === 0 ? VolumeX : effective < 50 ? Volume1 : Volume2
  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        onClick={() => {
          if (muted && volume === 0) setVolume(60)
          setMuted(!muted)
        }}
        aria-label={muted ? 'Unmute' : 'Mute'}
        className="text-muted-foreground hover:text-foreground"
      >
        <Icon className="size-5" />
      </button>
      <Slider
        value={[effective]}
        max={100}
        step={1}
        onValueChange={([v]) => {
          setVolume(v)
          setMuted(v === 0)
        }}
        aria-label="Volume on this device"
        className="w-28 [&_[data-slot=slider-range]]:bg-white [&_[data-slot=slider-thumb]]:border-0 [&_[data-slot=slider-thumb]]:bg-white [&_[data-slot=slider-track]]:bg-white/15"
      />
    </div>
  )
}

function Progress({ canSeek }: { canSeek: boolean }) {
  const position = usePlayerRuntime((s) => s.position)
  const duration = usePlayerRuntime((s) => s.duration)
  const seek = usePlayerRuntime((s) => s.actions?.seek)
  const [dragging, setDragging] = useState<number | null>(null)
  const value = dragging ?? position
  const max = Math.max(duration, 1)
  return (
    <div className="flex flex-col gap-2">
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
          'py-1 [&_[data-slot=slider-range]]:bg-white [&_[data-slot=slider-thumb]]:size-3.5 [&_[data-slot=slider-thumb]]:border-0 [&_[data-slot=slider-thumb]]:bg-white [&_[data-slot=slider-track]]:h-1 [&_[data-slot=slider-track]]:bg-white/15',
          !canSeek && 'disabled:opacity-100 [&_[data-slot=slider-thumb]]:hidden',
        )}
      />
      <div className="flex justify-between text-xs text-muted-foreground tabular-nums">
        <span>{formatDuration(value)}</span>
        <span>{duration > 0 ? formatDuration(duration) : '--:--'}</span>
      </div>
    </div>
  )
}

function DriftPill() {
  const status = usePlayerRuntime((s) => s.status)
  const drift = usePlayerRuntime((s) => s.driftMs)
  if (status === 'playing')
    return (
      <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-live/10 px-3 text-xs font-semibold text-green-400">
        <span className="size-1.5 rounded-full bg-live" aria-hidden />
        Synced{drift != null ? ` · ${drift} ms drift` : ''}
      </span>
    )
  const label = { paused: 'Paused', idle: 'Nothing playing', buffering: 'Buffering…', loading: 'Loading…', blocked: 'Tap to listen', unavailable: 'Player unavailable', error: 'Skipping…' }[status]
  return (
    <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-white/[0.06] px-3 text-xs font-semibold text-muted-foreground">
      <span className={cn('size-1.5 rounded-full', status === 'paused' || status === 'idle' ? 'bg-subtle' : 'bg-amber-400')} aria-hidden />
      {label}
    </span>
  )
}

export function PlayerCard({
  compact = false,
  mobile = false,
  onAddTrack,
}: {
  compact?: boolean
  mobile?: boolean
  onAddTrack: () => void
}) {
  const room = useRoomStore((s) => s.room)!
  const current = useRoomStore((s) => s.queue.find((q) => q.id === s.room?.currentItemId) ?? null)
  const queueLength = useRoomStore((s) => s.queue.length)
  const canControl = useRoomStore(selectCanControl)
  const canSkip = useRoomStore(selectCanSkip)
  const canQueue = useRoomStore(selectCanQueue)
  const status = usePlayerRuntime((s) => s.status)
  const busy = usePlayerRuntime((s) => s.busy)
  const errorMessage = usePlayerRuntime((s) => s.errorMessage)
  const position = usePlayerRuntime((s) => s.position)
  const duration = usePlayerRuntime((s) => s.duration)
  const actions = usePlayerRuntime((s) => s.actions)
  const { copy } = useCopy()

  const idle = room.playbackStatus === 'idle' || !room.currentVideoId
  const playing = room.playbackStatus === 'playing'
  const hostReason = canControl ? undefined : 'Only the host controls playback'
  const skipReason = canSkip ? undefined : 'The host controls skipping'

  const playButton = (size: 'lg' | 'sm') => (
    <ControlButton
      label={status === 'blocked' ? 'Listen in sync' : playing ? 'Pause' : 'Play'}
      disabled={status !== 'blocked' && !canControl}
      disabledReason={hostReason}
      onClick={() => (status === 'blocked' ? actions?.resume() : actions?.togglePlay())}
      className={cn('bg-white text-black shadow-lg hover:bg-white/90', size === 'lg' ? 'size-16' : 'size-12')}
    >
      {busy ? (
        <Loader2 className="size-6 animate-spin" />
      ) : playing && status !== 'blocked' ? (
        <Pause className={cn('fill-current', size === 'lg' ? 'size-7' : 'size-5')} />
      ) : (
        <Play className={cn('ml-0.5 fill-current', size === 'lg' ? 'size-7' : 'size-5')} />
      )}
    </ControlButton>
  )

  return (
    <section aria-label="Player" className="flex flex-col">
      {/* Badges sit above the video: nothing may overlay the YouTube player. */}
      {!compact && !mobile && (
        <div className="mb-3 flex items-center gap-2">
          {!idle && <LivePill />}
          <span className="inline-flex h-6 items-center gap-1.5 rounded-full bg-white/[0.06] px-2.5 text-[0.7rem] font-semibold">
            <Play className="size-3 fill-current" aria-hidden />
            YouTube
          </span>
          {!idle && (
            <span className="ml-auto inline-flex h-6 items-center gap-1.5 rounded-full bg-white/[0.06] px-2.5 text-[0.7rem] font-semibold">
              <Crown className="size-3 text-amber-400" aria-hidden />
              {playing ? 'Host is playing' : 'Host paused'}
            </span>
          )}
        </div>
      )}

      <PlayerSlot className="relative aspect-video w-full overflow-hidden rounded-2xl bg-[#0e0d16] ring-1 ring-white/[0.06]">
        {idle && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-[radial-gradient(60%_70%_at_50%_55%,#33266b,#16132e_60%,#0e0d16)] p-6 text-center">
            <Art variant="wave" className="size-20 rounded-2xl shadow-2xl sm:size-28" />
            <div>
              <p className="font-semibold">{queueLength ? 'The queue has finished' : 'The queue is empty'}</p>
              <p className="mt-1 text-sm text-muted-foreground">
                {canQueue ? 'Paste a YouTube link to get the music started for everyone.' : 'The host will start the music soon.'}
              </p>
            </div>
            {canQueue && (
              <button type="button" onClick={onAddTrack} className="inline-flex h-10 items-center gap-2 rounded-full bg-brand px-5 text-sm font-semibold">
                <ListPlus className="size-4" aria-hidden />
                Add a track
              </button>
            )}
          </div>
        )}
        {status === 'unavailable' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black p-6 text-center">
            <AlertTriangle className="size-7 text-amber-300" aria-hidden />
            <p className="max-w-sm text-sm">{errorMessage}</p>
            <button type="button" onClick={() => actions?.retryPlayer()} className="inline-flex h-9 items-center gap-2 rounded-full bg-raised px-4 text-sm font-semibold">
              <RefreshCw className="size-4" aria-hidden />
              Retry
            </button>
          </div>
        )}
      </PlayerSlot>

      {status === 'blocked' && (
        <button
          type="button"
          onClick={() => actions?.resume()}
          className="mt-3 flex h-12 items-center justify-center gap-2 rounded-2xl bg-white font-semibold text-black"
        >
          <Headphones className="size-5" aria-hidden />
          Tap to listen in sync
        </button>
      )}
      {status === 'error' && (
        <div className="mt-3 flex items-center gap-3 rounded-2xl border border-error/30 bg-error/[0.08] p-3 pl-4">
          <AlertTriangle className="size-5 shrink-0 text-red-400" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">Video unavailable</p>
            <p className="truncate text-xs text-muted-foreground">
              {errorMessage} {canControl || canSkip ? 'Skipping in 5 s…' : 'Waiting for the host to skip it.'}
            </p>
          </div>
          {(canControl || canSkip) && (
            <button type="button" onClick={() => actions?.next()} className="h-8 shrink-0 rounded-full bg-raised px-3.5 text-xs font-semibold">
              Skip now
            </button>
          )}
        </div>
      )}

      {compact ? (
        <div className="mt-3 flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{current && !idle ? current.title : 'Nothing playing'}</p>
            <p className="truncate text-sm text-muted-foreground">
              {current && !idle ? `${current.artist ?? 'YouTube'} · ${formatDuration(position)} / ${duration ? formatDuration(duration) : '--:--'}` : room.name}
            </p>
          </div>
          {playButton('sm')}
        </div>
      ) : (
        <>
          <div className="mt-5 flex items-start gap-4">
            <div className="min-w-0 flex-1">
              <h2 className={cn('truncate font-bold tracking-tight', mobile ? 'text-xl' : 'text-2xl sm:text-[1.75rem]')}>{current && !idle ? current.title : room.name}</h2>
              <p className="mt-1 truncate text-muted-foreground">
                {current && !idle ? (
                  <>
                    {current.artist ?? 'YouTube'} <span className="text-subtle">· added by {current.addedByNickname}</span>
                  </>
                ) : (
                  (room.description ?? 'Queue something to get started')
                )}
              </p>
            </div>
            {mobile && <SyncPill state={status === 'playing' || status === 'paused' || status === 'idle' ? 'synced' : 'syncing'} className="h-8 px-3 text-xs" />}
            {current && !idle && !mobile && (
              <div className="flex shrink-0 gap-2">
                <button
                  type="button"
                  onClick={() => copy(watchUrl(current.videoId)).then(() => toast.success('Track link copied'))}
                  className="flex size-10 items-center justify-center rounded-full bg-white/[0.06] hover:bg-white/10"
                  aria-label="Copy track link"
                >
                  <Link2 className="size-4.5" />
                </button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button type="button" className="flex size-10 items-center justify-center rounded-full bg-white/[0.06] hover:bg-white/10" aria-label="More track options">
                      <MoreHorizontal className="size-4.5" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-52 rounded-2xl border border-white/[0.08] bg-card p-1.5">
                    <DropdownMenuItem className="h-10 rounded-xl" asChild>
                      <a href={watchUrl(current.videoId)} target="_blank" rel="noreferrer">
                        <ExternalLink />
                        Open on YouTube
                      </a>
                    </DropdownMenuItem>
                    <DropdownMenuItem className="h-10 rounded-xl" onSelect={() => actions?.resume()}>
                      <RefreshCw />
                      Resync my player
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            )}
          </div>

          <div className={mobile ? 'mt-4' : 'mt-6'}>
            <Progress canSeek={canControl && !idle} />
          </div>

          <div className="mt-3 flex items-center justify-center gap-5 sm:gap-8">
            <SeekButton direction="back" disabled={!canControl || idle} disabledReason={hostReason} onClick={() => actions?.seekBy(-10)} />
            <ControlButton
              label="Previous track"
              disabled={!canSkip || (idle && queueLength === 0)}
              disabledReason={skipReason}
              onClick={() => actions?.previous()}
              className="size-11 text-foreground hover:bg-white/5"
            >
              <SkipBack className="size-6 fill-current" />
            </ControlButton>
            {playButton('lg')}
            <ControlButton
              label="Next track"
              disabled={!canSkip || (idle && queueLength === 0)}
              disabledReason={skipReason}
              onClick={() => actions?.next()}
              className="size-11 text-foreground hover:bg-white/5"
            >
              <SkipForward className="size-6 fill-current" />
            </ControlButton>
            <SeekButton direction="forward" disabled={!canControl || idle} disabledReason={hostReason} onClick={() => actions?.seekBy(10)} />
          </div>

          <div className={cn('mt-4 flex flex-wrap items-center justify-between gap-3', mobile && 'hidden')}>
            <Volume />
            <div className="flex items-center gap-2">
              <DriftPill />
              <span className="hidden h-7 items-center gap-1.5 rounded-full bg-white/[0.06] px-3 text-xs font-semibold text-muted-foreground sm:inline-flex">
                <Crown className="size-3.5 text-amber-400" aria-hidden />
                {canControl ? 'You control playback' : 'Host controls playback'}
              </span>
            </div>
          </div>
        </>
      )}
    </section>
  )
}
