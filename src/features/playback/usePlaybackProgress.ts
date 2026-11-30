import { useEffect, useRef, useState } from 'react'
import { PlayerState } from '@/lib/youtube/iframe-api'
import type { PlaybackState } from '@/types/domain'
import { serverNow } from './clock'
import { expectedPosition } from './sync'
import type { PlayerHandle } from './useYouTubePlayer'

export interface Progress {
  position: number
  duration: number
}

/**
 * Position/duration for the progress bar. Uses the local player when it is
 * actually playing, and the room's extrapolated position otherwise (e.g. while
 * the browser is waiting for a tap to allow audio).
 */
export function usePlaybackProgress(player: PlayerHandle, ready: boolean, playback: PlaybackState | null): Progress {
  const [progress, setProgress] = useState<Progress>({ position: 0, duration: 0 })
  const playbackRef = useRef(playback)
  useEffect(() => {
    playbackRef.current = playback
  })

  useEffect(() => {
    const update = () => {
      const state = playbackRef.current
      if (!state || !state.videoId || state.status === 'idle') {
        setProgress((p) => (p.position === 0 && p.duration === 0 ? p : { position: 0, duration: 0 }))
        return
      }
      const ps = ready ? player.state() : PlayerState.UNSTARTED
      const local = ps === PlayerState.PLAYING || ps === PlayerState.PAUSED || ps === PlayerState.BUFFERING
      const duration = ready ? player.duration() : 0
      const raw = local ? player.currentTime() : expectedPosition(state, serverNow())
      const position = duration > 0 ? Math.min(raw, duration) : raw
      setProgress((p) =>
        Math.abs(p.position - position) < 0.05 && p.duration === duration ? p : { position, duration },
      )
    }
    update()
    const id = window.setInterval(update, 250)
    return () => window.clearInterval(id)
  }, [player, ready])

  return progress
}
