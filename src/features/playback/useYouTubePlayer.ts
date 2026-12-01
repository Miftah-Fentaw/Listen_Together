import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { loadYouTubeApi, PlayerState } from '@/lib/youtube/iframe-api'

/** A small, null-safe facade over YT.Player. Every call is a no-op until ready. */
export interface PlayerHandle {
  load: (videoId: string, startSeconds: number) => void
  cue: (videoId: string, startSeconds: number) => void
  play: () => void
  pause: () => void
  seek: (seconds: number) => void
  stop: () => void
  currentTime: () => number
  duration: () => number
  state: () => number
  setVolume: (volume: number) => void
  setMuted: (muted: boolean) => void
}

export interface PlayerError {
  code: number
  videoId: string | null
}

/**
 * Creates the YouTube player inside `host`. Takes the element itself (not a
 * ref) so the player is created whenever the container mounts, even if that
 * happens after this hook first runs.
 */
export function useYouTubePlayer(host: HTMLDivElement | null) {
  const playerRef = useRef<YT.Player | null>(null)
  const videoIdRef = useRef<string | null>(null)
  const [ready, setReady] = useState(false)
  const [playerState, setPlayerState] = useState<number>(PlayerState.UNSTARTED)
  const [error, setError] = useState<PlayerError | null>(null)
  const [apiError, setApiError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!host) return
    let cancelled = false
    let player: YT.Player | null = null
    // Content blockers and network filters often block the embed silently.
    const readyTimeout = window.setTimeout(() => {
      if (!cancelled && !playerRef.current) {
        setApiError('The YouTube player did not load. A content blocker or network filter may be blocking YouTube.')
      }
    }, 15_000)
    // YT replaces the target element with an iframe, so give it a throwaway node.
    const mount = document.createElement('div')
    host.appendChild(mount)

    loadYouTubeApi()
      .then((YTApi) => {
        if (cancelled) return
        player = new YTApi.Player(mount, {
          width: '100%',
          height: '100%',
          host: 'https://www.youtube-nocookie.com',
          playerVars: {
            autoplay: 0,
            controls: 0,
            disablekb: 1,
            fs: 0,
            iv_load_policy: 3,
            playsinline: 1,
            rel: 0,
            origin: window.location.origin,
          },
          events: {
            onReady: () => {
              if (cancelled) return
              window.clearTimeout(readyTimeout)
              playerRef.current = player
              setApiError(null)
              setReady(true)
            },
            onStateChange: (event) => {
              if (!cancelled) setPlayerState(event.data)
            },
            onError: (event) => {
              if (!cancelled) setError({ code: Number(event.data), videoId: videoIdRef.current })
            },
          },
        })
      })
      .catch((err: Error) => {
        if (!cancelled) setApiError(err.message)
      })

    return () => {
      cancelled = true
      window.clearTimeout(readyTimeout)
      playerRef.current = null
      setReady(false)
      try {
        player?.destroy()
      } catch {
        /* player may not have finished initialising */
      }
      mount.remove()
      host.replaceChildren()
    }
  }, [host, attempt])

  const handle = useMemo<PlayerHandle>(() => {
    const p = () => playerRef.current
    return {
      load: (videoId, startSeconds) => {
        videoIdRef.current = videoId
        setError(null)
        p()?.loadVideoById({ videoId, startSeconds: Math.max(0, startSeconds) })
      },
      cue: (videoId, startSeconds) => {
        videoIdRef.current = videoId
        setError(null)
        p()?.cueVideoById({ videoId, startSeconds: Math.max(0, startSeconds) })
      },
      play: () => p()?.playVideo(),
      pause: () => p()?.pauseVideo(),
      seek: (seconds) => p()?.seekTo(Math.max(0, seconds), true),
      stop: () => {
        videoIdRef.current = null
        p()?.stopVideo()
      },
      currentTime: () => p()?.getCurrentTime?.() ?? 0,
      duration: () => p()?.getDuration?.() ?? 0,
      state: () => (p()?.getPlayerState?.() as number | undefined) ?? PlayerState.UNSTARTED,
      setVolume: (volume) => p()?.setVolume(volume),
      setMuted: (muted) => (muted ? p()?.mute() : p()?.unMute()),
    }
  }, [])

  const clearError = useCallback(() => setError(null), [])

  /** Tear the player down and build a fresh one (after a load failure). */
  const retry = useCallback(() => {
    setApiError(null)
    setAttempt((n) => n + 1)
  }, [])

  return { handle, ready, playerState, error, clearError, apiError, retry }
}
