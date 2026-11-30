// YouTube URL parsing. Mirrors supabase/functions/_shared/youtube.ts.

const ID_RE = /^[A-Za-z0-9_-]{11}$/

const YT_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
  'youtu.be',
])

/**
 * Extracts an 11-character video id from the common URL shapes:
 * watch?v=, youtu.be/, /embed/, /shorts/, /live/, music.youtube.com, or a bare id.
 */
export function extractVideoId(input: string): string | null {
  const trimmed = input.trim()
  if (ID_RE.test(trimmed)) return trimmed

  let url: URL
  try {
    url = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`)
  } catch {
    return null
  }
  const host = url.hostname.toLowerCase()
  if (!YT_HOSTS.has(host)) return null

  if (host === 'youtu.be') {
    const id = url.pathname.split('/')[1] ?? ''
    return ID_RE.test(id) ? id : null
  }

  const v = url.searchParams.get('v')
  if (v && ID_RE.test(v)) return v

  const [, kind, id] = url.pathname.split('/')
  if (['embed', 'shorts', 'live', 'v', 'e'].includes(kind ?? '') && id && ID_RE.test(id)) return id
  return null
}

export function thumbnailUrl(videoId: string, quality: 'mq' | 'hq' | 'maxres' = 'hq'): string {
  const file = quality === 'maxres' ? 'maxresdefault' : `${quality}default`
  return `https://i.ytimg.com/vi/${videoId}/${file}.jpg`
}

export function watchUrl(videoId: string): string {
  return `https://www.youtube.com/watch?v=${videoId}`
}
