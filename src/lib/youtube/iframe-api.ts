// Loads the official YouTube IFrame Player API exactly once.
// https://developers.google.com/youtube/iframe_api_reference

declare global {
  interface Window {
    onYouTubeIframeAPIReady?: () => void
  }
}

let loader: Promise<typeof YT> | null = null

export function loadYouTubeApi(): Promise<typeof YT> {
  if (typeof window === 'undefined') return Promise.reject(new Error('No window'))
  if (window.YT?.Player) return Promise.resolve(window.YT)

  loader ??= new Promise<typeof YT>((resolve, reject) => {
    const previous = window.onYouTubeIframeAPIReady
    window.onYouTubeIframeAPIReady = () => {
      previous?.()
      resolve(window.YT)
    }
    const script = document.createElement('script')
    script.src = 'https://www.youtube.com/iframe_api'
    script.async = true
    script.onerror = () => {
      loader = null
      reject(new Error('Could not load the YouTube player. Check your connection or ad blocker.'))
    }
    document.head.appendChild(script)
  })
  return loader
}

/** YT.PlayerState values, without relying on the global at import time. */
export const PlayerState = {
  UNSTARTED: -1,
  ENDED: 0,
  PLAYING: 1,
  PAUSED: 2,
  BUFFERING: 3,
  CUED: 5,
} as const

export function describePlayerError(code: number): string {
  switch (code) {
    case 2:
      return 'This video link is invalid.'
    case 5:
      return 'This video cannot be played in your browser.'
    case 100:
      return 'This video was removed or is private.'
    case 101:
    case 150:
      return 'The owner of this video does not allow it to be played here.'
    default:
      return 'This video could not be played.'
  }
}
