// Calls the database RPCs (supabase/migrations/*_client_rpc.sql) and turns
// their error codes into messages people can act on.

import type { PostgrestError } from '@supabase/supabase-js'
import { ensureSession, resetSession } from '@/features/authentication/session'
import { getSupabase } from './client'
import { databaseNotReadyMessage, unreachableMessage } from './errors'

/** A user-presentable error from an RPC or the network. */
export class ApiError extends Error {
  readonly code: string
  readonly status: number
  /** Extra fields sent with the error, e.g. { attemptsLeft: 2 }. */
  readonly details: Record<string, unknown>

  constructor(message: string, code: string, status: number, details: Record<string, unknown> = {}) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.status = status
    this.details = details
  }
}

const DEV = import.meta.env.DEV
export const SEARCH_UNAVAILABLE = 'Search isn’t available yet. You can still paste a YouTube link.'

const MESSAGES: Record<string, string> = {
  not_authenticated: 'Your session expired. Refresh the page and try again.',
  room_not_found: 'This room does not exist or has closed.',
  invalid_invite: 'That code doesn’t match any room. Check for typos and try again.',
  not_a_member: 'You are not in this room.',
  not_host: 'Only the host can do that.',
  not_allowed: 'The host has not allowed listeners to do that.',
  banned: 'You were removed from this room by the host.',
  room_full: 'This room is full.',
  queue_full: 'The queue is full. Remove a few tracks first.',
  queue_empty: 'The queue is empty. Add a track first.',
  queue_changed: 'The queue changed while you were editing it. Try again.',
  nothing_playing: 'Nothing is playing right now.',
  item_not_found: 'That track is no longer in the queue.',
  participant_not_found: 'That listener already left.',
  invalid_target: 'You cannot do that to yourself.',
  invalid_action: 'Unknown action.',
  invalid_position: 'Invalid playback position.',
  invalid_input: 'Some of that input isn’t valid.',
  invalid_nickname: 'Nicknames are 2–20 characters and can’t start with a symbol.',
  nickname_taken: 'Someone in this room already uses that nickname.',
  invalid_room_name: 'Room names are 1–40 characters.',
  invalid_description: 'Descriptions are at most 160 characters.',
  invalid_capacity: 'Capacity must be between 2 and 500 listeners.',
  invalid_genre: 'Pick one of the listed genres.',
  invalid_url: 'Paste a YouTube video link, like https://youtu.be/… or youtube.com/watch?v=…',
  embed_disabled: 'The owner of this video doesn’t allow it to be played on other sites.',
  video_unavailable: 'This video is private, removed or doesn’t exist.',
  youtube_error: 'YouTube didn’t respond. Try again in a moment.',
  invalid_search: 'Search with 2 to 100 letters.',
  search_not_set_up: DEV
    ? 'Search needs a YouTube API key. See “YouTube search” in the README. Pasting links works without it.'
    : SEARCH_UNAVAILABLE,
  search_key_rejected: DEV
    ? 'YouTube refused the API key. Check that the key is right, that “YouTube Data API v3” is turned on, and that the key isn’t limited to certain websites.'
    : SEARCH_UNAVAILABLE,
  search_quota: 'Search has reached YouTube’s limit for today. It resets at midnight Pacific time. You can still paste a link.',
  search_limit: 'You’ve searched a lot today. New searches work again tomorrow. You can still paste a link.',
  invite_required: 'Private rooms need an invitation code.',
  not_private: 'This room is public, so it has no invitation code.',
  rate_limited: 'You’re doing that too often. Wait a moment and try again.',
  server_misconfigured: 'The server is missing its invite-code secret. Re-run the database migrations.',
}

const SESSION_CODES = new Set(['PGRST301', 'PGRST302', 'PGRST303'])
const MISSING_SCHEMA_CODES = new Set(['PGRST202', 'PGRST205', '42883', '42P01'])

function toApiError(error: PostgrestError, status: number): ApiError {
  if (status === 0 || /failed to fetch|networkerror|fetcherror|load failed/i.test(error.message)) {
    return new ApiError(unreachableMessage(), 'network', 0)
  }
  if (MISSING_SCHEMA_CODES.has(error.code)) return new ApiError(databaseNotReadyMessage(), 'not_set_up', status)
  if (error.code === '42501') return new ApiError('You don’t have permission to do that.', 'forbidden', status)
  const known = MESSAGES[error.message]
  if (known) return new ApiError(known, error.message, status)
  console.error('Unexpected RPC error', error)
  return new ApiError(
    import.meta.env.DEV ? `Unexpected error: ${error.message}` : 'Something went wrong. Please try again.',
    error.code || 'error',
    status,
  )
}

/**
 * Calls an RPC as the visitor's anonymous session. Soft failures come back as
 * { error: { code, ... } } (e.g. wrong invite code + attemptsLeft) and are
 * thrown as ApiError too. A session the server rejects is replaced once.
 */
export async function callRpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const supabase = getSupabase()
  for (let attempt = 0; attempt < 2; attempt++) {
    await ensureSession()
    const { data, error, status } = await supabase.rpc(fn, args)
    if (!error) {
      const soft = (data as { error?: { code: string } & Record<string, unknown> } | null)?.error
      if (soft) {
        const { code, ...details } = soft
        throw new ApiError(MESSAGES[code] ?? 'That didn’t work.', code, 400, details)
      }
      return data as T
    }
    if ((status === 401 || SESSION_CODES.has(error.code)) && attempt === 0) {
      await resetSession()
      continue
    }
    throw toApiError(error, status)
  }
  throw new ApiError(MESSAGES.not_authenticated, 'not_authenticated', 401)
}

export function errorMessage(error: unknown, fallback = 'Something went wrong.'): string {
  if (error instanceof ApiError) return error.message
  if (error instanceof Error && error.message) return error.message
  return fallback
}
