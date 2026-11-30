// Owns the YouTube player for the active room: sync engine, progress and drift
// metrics, the actions the UI calls, presence status and keyboard shortcuts.
// Lives at the app root so playback continues while browsing (mini-player).

import { useCallback, useEffect, useMemo, useRef, type RefObject } from 'react'
import { toast } from 'sonner'
import { updatePlayback, type PlaybackAction } from '@/features/playback/api'
import { serverNow } from '@/features/playback/clock'
import { expectedPosition } from '@/features/playback/sync'
import { usePlaybackSync } from '@/features/playback/usePlaybackSync'
import { useYouTubePlayer } from '@/features/playback/useYouTubePlayer'
import { describePlayerError, PlayerState } from '@/lib/youtube/iframe-api'
import { playbackFromRoom } from '@/lib/supabase/mappers'
import { errorMessage } from '@/lib/supabase/rpc'
import { usePlayerPrefs } from '@/stores/player-store'
import { usePlayerRuntime, usePlayerSlot, type PlayerStatus } from '@/stores/player-runtime'
import { selectCanControl, selectCanSkip, useRoomStore } from '@/stores/room-store'
import type { ListenerStatus } from '@/types/domain'

const PRESENCE_STATUS: Record<PlayerStatus, ListenerStatus> = {
  idle: 'idle',
  loading: 'buffering',
  playing: 'listening',
  buffering: 'buffering',
  paused: 'paused',
  blocked: 'blocked',
  unavailable: 'blocked',
  error: 'buffering',
}

export function usePlayerEngine(hostRef: RefObject<HTMLDivElement | null>) {
  const room = useRoomStore((s) => s.room)
  const canControl = useRoomStore(selectCanControl)
  const canSkip = useRoomStore(selectCanSkip)
  const volume = usePlayerPrefs((s) => s.volume)
  const muted = usePlayerPrefs((s) => s.muted)
  const setRuntime = usePlayerRuntime((s) => s.set)

  const { handle: player, ready, playerState, error, apiError, retry } = useYouTubePlayer(hostRef)
  const roomId = room?.id ?? null

  const playback = useMemo(
    () => (room ? playbackFromRoom(room) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [room?.playbackVersion, room?.currentItemId, room?.currentVideoId, room?.playbackStatus, room?.playbackPosition, room?.playbackUpdatedAt],
  )

  const syncRef = useRef<ReturnType<typeof usePlaybackSync> | null>(null)

  const run = useCallback(
    async (action: PlaybackAction, extra: { position?: number; itemId?: string } = {}, optimistic?: () => void) => {
      if (!roomId) return
      optimistic?.()
      setRuntime({ busy: true })
      try {
        await updatePlayback(roomId, action, extra)
      } catch (err) {
        toast.error(errorMessage(err, 'Playback update failed.'))
        syncRef.current?.resync()
      } finally {
        setRuntime({ busy: false })
      }
    },
    [roomId, setRuntime],
  )

  const onTrackEnded = useCallback(
    (itemId: string) => {
      if (!roomId) return
      updatePlayback(roomId, 'ended', { itemId }).catch(() => syncRef.current?.resetEndedReport())
    },
    [roomId],
  )

  const sync = usePlaybackSync({ player, ready, playback, canControl: canControl || canSkip, onTrackEnded })
  const { resume } = sync
  useEffect(() => {
    syncRef.current = sync
  })

  // ---------------------------------------------------------------- status
  const isIdle = !playback || playback.status === 'idle' || !playback.videoId
  const showError = Boolean(error && playback && error.videoId === playback.videoId && !isIdle)
  const status: PlayerStatus = isIdle
    ? 'idle'
    : apiError
      ? 'unavailable'
      : showError
        ? 'error'
        : !ready
          ? 'loading'
          : sync.blocked
            ? 'blocked'
            : playback.status === 'paused'
              ? 'paused'
              : playerState === PlayerState.BUFFERING || playerState === PlayerState.UNSTARTED
                ? 'buffering'
                : 'playing'

  useEffect(() => {
    setRuntime({
      status,
      errorMessage: apiError ?? (showError && error ? describePlayerError(error.code) : null),
    })
    useRoomStore.getState().updatePresence({ status: PRESENCE_STATUS[status] })
  }, [status, apiError, showError, error, setRuntime])

  // ------------------------------------------------- progress + drift metrics
  const playbackRef = useRef(playback)
  useEffect(() => {
    playbackRef.current = playback
  })
  useEffect(() => {
    let drift: number | null = null
    const id = window.setInterval(() => {
      const state = playbackRef.current
      if (!state || !state.videoId || state.status === 'idle') {
        setRuntime({ position: 0, duration: 0, driftMs: null })
        return
      }
      const ps = ready ? player.state() : PlayerState.UNSTARTED
      const local = ps === PlayerState.PLAYING || ps === PlayerState.PAUSED || ps === PlayerState.BUFFERING
      const expected = expectedPosition(state, serverNow())
      const duration = ready ? player.duration() : 0
      const raw = local ? player.currentTime() : expected
      if (ps === PlayerState.PLAYING && state.status === 'playing') {
        const sample = Math.abs(player.currentTime() - expected) * 1000
        drift = drift == null ? sample : drift * 0.8 + sample * 0.2
      } else if (state.status !== 'playing') {
        drift = null
      }
      setRuntime({
        position: duration > 0 ? Math.min(raw, duration) : raw,
        duration,
        driftMs: drift == null ? null : Math.round(drift),
      })
    }, 250)
    return () => window.clearInterval(id)
  }, [player, ready, setRuntime])

  // ------------------------------------------------------------ local volume
  useEffect(() => {
    if (!ready) return
    player.setVolume(volume)
    player.setMuted(muted)
  }, [ready, player, volume, muted])

  // Unplayable video: a controller skips it automatically after a moment.
  useEffect(() => {
    if (!showError || !(canControl || canSkip) || !playback?.itemId) return
    const itemId = playback.itemId
    const timer = window.setTimeout(() => onTrackEnded(itemId), 5000)
    return () => window.clearTimeout(timer)
  }, [showError, canControl, canSkip, playback?.itemId, onTrackEnded])

  // ----------------------------------------------------------------- actions
  const actions = useMemo(
    () => ({
      togglePlay: () => {
        const state = playbackRef.current
        if (state?.status === 'playing') {
          const local = player.state() === PlayerState.PLAYING ? player.currentTime() : undefined
          void run('pause', { position: local }, () => player.pause())
        } else {
          void run('play', {}, () => {
            if (state?.videoId && state.status !== 'idle') player.play()
          })
        }
      },
      seek: (seconds: number) => void run('seek', { position: seconds }, () => player.seek(seconds)),
      seekBy: (delta: number) => {
        const state = playbackRef.current
        if (!state || !state.videoId) return
        const base = player.state() === PlayerState.PLAYING ? player.currentTime() : expectedPosition(state, serverNow())
        const target = Math.max(0, base + delta)
        void run('seek', { position: target }, () => player.seek(target))
      },
      next: () => void run('next'),
      previous: () => void run('previous'),
      playItem: (itemId: string) => void run('play_item', { itemId }),
      resume,
      retryPlayer: retry,
      toggleMute: () => {
        const prefs = usePlayerPrefs.getState()
        if (prefs.muted && prefs.volume === 0) prefs.setVolume(60)
        prefs.setMuted(!prefs.muted)
      },
    }),
    [player, run, resume, retry],
  )
  useEffect(() => {
    setRuntime({ actions })
  }, [actions, setRuntime])

  // ------------------------------------------- shortcuts (room page only)
  const slot = usePlayerSlot((s) => s.slot)
  useEffect(() => {
    if (!slot) return
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return
      if (target?.closest('input, textarea, select, [contenteditable], [role=dialog], [role=menu]')) return
      if (e.code === 'Space' && canControl) {
        if (target?.closest('button, [role=button], [role=slider]')) return
        e.preventDefault()
        actions.togglePlay()
      } else if (e.key === 'ArrowLeft' && canControl && !target?.closest('[role=slider]')) {
        e.preventDefault()
        actions.seekBy(-10)
      } else if (e.key === 'ArrowRight' && canControl && !target?.closest('[role=slider]')) {
        e.preventDefault()
        actions.seekBy(10)
      } else if (e.key === 'm' || e.key === 'M') {
        actions.toggleMute()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [slot, canControl, actions])

  return { status, isIdle }
}
