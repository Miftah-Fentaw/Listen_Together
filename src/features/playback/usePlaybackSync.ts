// The synchronisation engine.
//
// The room's playback state (video, status, position, server timestamp,
// version) is authoritative and only changes through the update_playback RPC. This
// hook makes the local YouTube player follow it:
//
//   1. On every state change: load/cue the right video, play/pause, seek.
//   2. Every second while playing: measure drift against the extrapolated
//      position and hard-seek when it exceeds DRIFT_TOLERANCE (with a cooldown
//      so buffering players are not hammered).
//   3. If the browser blocks autoplay (or the user paused the iframe), flag
//      `blocked` so the UI can ask for a tap — calling play() from a click
//      handler satisfies autoplay policies.
//   4. When a controller's player reaches the end, report 'ended' once; the
//      server advances the queue idempotently.

import { useCallback, useEffect, useRef, useState } from 'react'
import { PlayerState } from '@/lib/youtube/iframe-api'
import type { PlaybackState } from '@/types/domain'
import { serverNow } from './clock'
import { BLOCKED_AFTER_MS, expectedPosition, needsCorrection, SEEK_COOLDOWN_MS } from './sync'
import type { PlayerHandle } from './useYouTubePlayer'

interface Options {
  player: PlayerHandle
  ready: boolean
  playback: PlaybackState | null
  canControl: boolean
  onTrackEnded: (itemId: string) => void
}

export function usePlaybackSync({ player, ready, playback, canControl, onTrackEnded }: Options) {
  const [blocked, setBlocked] = useState(false)

  const playbackRef = useRef(playback)
  const canControlRef = useRef(canControl)
  const onEndedRef = useRef(onTrackEnded)
  useEffect(() => {
    playbackRef.current = playback
    canControlRef.current = canControl
    onEndedRef.current = onTrackEnded
  })

  const loadedItem = useRef<string | null>(null)
  const loadedVideo = useRef<string | null>(null)
  const lastSeekAt = useRef(0)
  const mismatchSince = useRef<number | null>(null)
  const endedReported = useRef<string | null>(null)

  // A rebuilt player starts empty: forget what the previous instance had loaded.
  useEffect(() => {
    if (!ready) {
      loadedItem.current = null
      loadedVideo.current = null
    }
  }, [ready])

  const apply = useCallback(() => {
    const state = playbackRef.current
    if (!ready || !state) return

    if (state.status === 'idle' || !state.videoId) {
      if (loadedVideo.current) player.stop()
      loadedVideo.current = null
      loadedItem.current = null
      mismatchSince.current = null
      setBlocked(false)
      return
    }

    const expected = expectedPosition(state, serverNow())

    // New track (compare the queue item too: the same video may be queued twice).
    if (loadedVideo.current !== state.videoId || loadedItem.current !== state.itemId) {
      loadedVideo.current = state.videoId
      loadedItem.current = state.itemId
      endedReported.current = null
      mismatchSince.current = null
      lastSeekAt.current = performance.now()
      if (state.status === 'playing') player.load(state.videoId, expected)
      else player.cue(state.videoId, state.position)
      return
    }

    const ps = player.state()
    if (state.status === 'playing') {
      if (needsCorrection(player.currentTime(), expected, 0.5)) {
        player.seek(expected)
        lastSeekAt.current = performance.now()
      }
      if (ps !== PlayerState.PLAYING && ps !== PlayerState.BUFFERING) player.play()
    } else {
      // seekTo on a cued/unstarted video would start playback; those were cued at the right offset already.
      const started = ps === PlayerState.PLAYING || ps === PlayerState.BUFFERING || ps === PlayerState.PAUSED
      if (ps === PlayerState.PLAYING || ps === PlayerState.BUFFERING) player.pause()
      // Commands are processed in order, so a seek right after pause keeps the player paused.
      if (started && needsCorrection(player.currentTime(), state.position, 0.4)) player.seek(state.position)
      mismatchSince.current = null
      setBlocked(false)
    }
  }, [player, ready])

  // 1. Follow the authoritative state.
  useEffect(() => {
    apply()
  }, [apply, playback?.version, playback?.itemId, playback?.status, playback?.videoId])

  // 2–4. Drift correction, autoplay detection and end-of-track reporting.
  useEffect(() => {
    if (!ready) return
    const tick = () => {
      const state = playbackRef.current
      if (!state || state.status === 'idle' || !state.videoId) {
        mismatchSince.current = null
        return
      }
      if (loadedItem.current !== state.itemId) {
        apply()
        return
      }

      const ps = player.state()
      const now = performance.now()

      if (state.status === 'paused') {
        mismatchSince.current = null
        // Someone clicked play on the embed itself, or the pause landed late: hold the room's position.
        if (ps === PlayerState.PLAYING) player.pause()
        if (
          (ps === PlayerState.PAUSED || ps === PlayerState.PLAYING) &&
          needsCorrection(player.currentTime(), state.position, 0.4) &&
          now - lastSeekAt.current > 1000
        ) {
          player.seek(state.position)
          lastSeekAt.current = now
        }
        return
      }

      if (ps === PlayerState.PLAYING) {
        mismatchSince.current = null
        setBlocked(false)
        const expected = expectedPosition(state, serverNow())
        const duration = player.duration()
        // Past the end on the room clock: let the ENDED branch handle it.
        if (duration > 0 && expected >= duration - 0.25) return
        if (needsCorrection(player.currentTime(), expected) && now - lastSeekAt.current > SEEK_COOLDOWN_MS) {
          player.seek(expected)
          lastSeekAt.current = now
        }
      } else if (ps === PlayerState.ENDED) {
        mismatchSince.current = null
        setBlocked(false)
        if (canControlRef.current && state.itemId && endedReported.current !== state.itemId) {
          endedReported.current = state.itemId
          onEndedRef.current(state.itemId)
        }
      } else if (ps !== PlayerState.BUFFERING) {
        // Unstarted, cued or paused while the room is playing.
        if (mismatchSince.current == null) {
          mismatchSince.current = now
          player.play()
        } else if (now - mismatchSince.current > BLOCKED_AFTER_MS) {
          setBlocked(true)
        }
      }
    }
    const id = window.setInterval(tick, 1000)
    return () => window.clearInterval(id)
  }, [ready, player, apply])

  // Resync immediately when the tab becomes visible again.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') apply()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [apply])

  /** Must be called from a user gesture (click/tap) to satisfy autoplay rules. */
  const resume = useCallback(() => {
    const state = playbackRef.current
    if (!state || !state.videoId) return
    mismatchSince.current = null
    setBlocked(false)
    if (state.status === 'playing') {
      player.play()
      player.seek(expectedPosition(state, serverNow()))
      lastSeekAt.current = performance.now()
    }
  }, [player])

  /** Allow a controller to report the same track again (e.g. after a failed request). */
  const resetEndedReport = useCallback(() => {
    endedReported.current = null
  }, [])

  return { blocked, resume, resync: apply, resetEndedReport }
}
