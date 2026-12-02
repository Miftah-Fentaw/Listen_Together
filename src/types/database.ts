// Raw row shapes as returned by PostgREST / Realtime broadcasts (snake_case).
// Regenerate full types any time with:
//   npx supabase gen types typescript --project-id <ref> > src/types/supabase.gen.ts

import type { MessageKind, ParticipantRole, PlaybackStatus, RoomVisibility } from './domain'

export interface RoomRow {
  id: string
  slug: string
  name: string
  description: string | null
  visibility: RoomVisibility
  genre: string | null
  max_participants: number
  allow_guest_queue: boolean
  allow_guest_reorder: boolean
  allow_guest_skip: boolean
  chat_enabled: boolean
  slow_mode_seconds: number
  current_item_id: string | null
  current_video_id: string | null
  playback_status: PlaybackStatus
  playback_position: number
  playback_updated_at: string
  playback_version: number
  created_at: string
  last_activity_at: string
}

export interface ParticipantRow {
  id: string
  room_id: string
  user_id: string
  nickname: string
  role: ParticipantRole
  chat_muted: boolean
  joined_at: string
  last_seen_at: string
}

export interface QueueItemRow {
  id: string
  room_id: string
  video_id: string
  title: string
  artist: string | null
  thumbnail_url: string | null
  duration_seconds: number | null
  added_by: string | null
  added_by_nickname: string
  position: number
  created_at: string
}

export interface MessageRow {
  id: string
  room_id: string
  participant_id: string | null
  user_id: string | null
  kind: MessageKind
  nickname: string | null
  content: string
  meta: Record<string, unknown> | null
  created_at: string
}

export interface PublicRoomRow {
  id: string
  slug: string
  name: string
  description: string | null
  genre: string | null
  host_nickname: string | null
  host_user_id: string | null
  listener_preview: { nickname: string; user_id: string }[] | null
  listener_count: number
  max_participants: number
  playback_status: PlaybackStatus
  current_video_id: string | null
  current_title: string | null
  current_artist: string | null
  current_thumbnail_url: string | null
  created_at: string
  last_activity_at: string
}

export interface RoomPreviewRow {
  id: string
  slug: string
  name: string
  description: string | null
  visibility?: RoomVisibility
  genre?: string | null
  host_nickname: string | null
  listener_count: number
  max_participants: number
  current_title: string | null
}

/** Payloads broadcast by database triggers on the private channel room:<id>. */
export interface RealtimeEvents {
  room: RoomRow
  participant: { op: 'INSERT' | 'UPDATE' | 'DELETE'; participant: ParticipantRow }
  queue: { room_id: string; op: string }
  message: MessageRow
  room_closed: { reason: 'closed_by_host' | 'inactive' }
  invite_reset: { room_id: string }
}

export const ROOM_COLUMNS =
  'id, slug, name, description, visibility, genre, max_participants, allow_guest_queue, allow_guest_reorder, allow_guest_skip, chat_enabled, slow_mode_seconds, current_item_id, current_video_id, playback_status, playback_position, playback_updated_at, playback_version, created_at, last_activity_at'

export const PARTICIPANT_COLUMNS = 'id, room_id, user_id, nickname, role, chat_muted, joined_at, last_seen_at'

export const QUEUE_COLUMNS =
  'id, room_id, video_id, title, artist, thumbnail_url, duration_seconds, added_by, added_by_nickname, position, created_at'

export const MESSAGE_COLUMNS = 'id, room_id, participant_id, user_id, kind, nickname, content, meta, created_at'
