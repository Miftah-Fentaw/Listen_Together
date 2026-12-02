import { ApiError, callRpc, SEARCH_UNAVAILABLE } from '@/lib/supabase/rpc'
import { extractVideoId } from '@/lib/youtube/parse'

export interface SearchResult {
  videoId: string
  title: string
  artist: string | null
  durationSeconds: number | null
}

export const SEARCH_MIN = 2
export const SEARCH_MAX = 100

/**
 * Searches YouTube through the database, which holds the API key and remembers
 * recent searches. YouTube allows few searches a day, so call this when someone
 * submits, never while they type.
 */
export async function searchYouTube(roomId: string, query: string): Promise<SearchResult[]> {
  try {
    const res = await callRpc<{ results: SearchResult[] }>('search_youtube', { p_room_id: roomId, p_query: query })
    return res.results
  } catch (err) {
    // Rooms work but this function is missing: only the search migration hasn't been run.
    if (err instanceof ApiError && err.code === 'not_set_up') {
      throw new ApiError(
        import.meta.env.DEV ? 'Search isn’t in your database yet. Run supabase/migrations/20261202000100_youtube_search.sql in the Supabase SQL editor.' : SEARCH_UNAVAILABLE,
        'search_not_set_up',
        err.status,
      )
    }
    throw err
  }
}

const LINK_RE = /^(https?:\/\/|[\w-]+(\.[\w-]+)+\/)\S+$/i

/**
 * What someone typed into the add box: a link to add (also when an app shared
 * it with the title in front), or words to search for. A bare 11-letter word is
 * a search here, even though it could be a video id.
 */
export function readAddInput(text: string): { kind: 'link'; url: string } | { kind: 'bad-link' } | { kind: 'search'; query: string } {
  const links = text.trim().split(/\s+/).filter((word) => LINK_RE.test(word))
  const url = links.find((link) => extractVideoId(link))
  if (url) return { kind: 'link', url }
  if (links.length) return { kind: 'bad-link' }
  return { kind: 'search', query: text.trim().replace(/\s+/g, ' ') }
}
