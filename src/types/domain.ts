// Application-level types (camelCase). Database rows are mapped into these in
// src/lib/supabase/mappers.ts so UI code never deals with snake_case rows.

export type RoomVisibility = 'public' | 'private'
export type ParticipantRole = 'host' | 'listener'
export type PlaybackStatus = 'idle' | 'playing' | 'paused'
export type MessageKind = 'user' | 'system'

export interface Room {
  id: string
  slug: string
  name: string
  description: string | null
  visibility: RoomVisibility
  genre: string | null
  maxParticipants: number
  allowGuestQueue: boolean
  allowGuestReorder: boolean
  allowGuestSkip: boolean
  chatEnabled: boolean
  slowModeSeconds: number
  currentItemId: string | null
  currentVideoId: string | null
  playbackStatus: PlaybackStatus
  /** Track offset in seconds at `playbackUpdatedAt`. */
  playbackPosition: number
  /** Server clock, epoch milliseconds. */
  playbackUpdatedAt: number
  playbackVersion: number
  createdAt: string
  lastActivityAt: string
}

export interface Participant {
  id: string
  roomId: string
  userId: string
  nickname: string
  role: ParticipantRole
  chatMuted: boolean
  joinedAt: string
  lastSeenAt: string
}

export interface QueueItem {
  id: string
  roomId: string
  videoId: string
  title: string
  artist: string | null
  thumbnailUrl: string | null
  durationSeconds: number | null
  addedBy: string | null
  addedByNickname: string
  position: number
  createdAt: string
}

export interface ChatMessage {
  id: string
  roomId: string
  participantId: string | null
  userId: string | null
  kind: MessageKind
  nickname: string | null
  content: string
  /** Structured details on system messages (joined, left, queue_add …). */
  meta: MessageMeta
  createdAt: string
  /** Optimistic message not yet confirmed by the server. */
  pending?: boolean
  failed?: boolean
}

export interface MessageMeta {
  type?: 'created' | 'joined' | 'left' | 'removed' | 'host' | 'queue_add'
  nickname?: string
  user_id?: string
  from?: string
  item_id?: string
  video_id?: string
  title?: string
  artist?: string | null
  thumbnail_url?: string | null
}

/** Authoritative, host-controlled playback state for a room. */
export interface PlaybackState {
  itemId: string | null
  videoId: string | null
  status: PlaybackStatus
  position: number
  updatedAt: number
  version: number
}

export interface PublicRoomSummary {
  id: string
  slug: string
  name: string
  description: string | null
  genre: string | null
  hostNickname: string | null
  hostUserId: string | null
  listenerPreview: { nickname: string; userId: string }[]
  listenerCount: number
  maxParticipants: number
  playbackStatus: PlaybackStatus
  currentVideoId: string | null
  currentTitle: string | null
  currentArtist: string | null
  currentThumbnailUrl: string | null
  createdAt: string
  lastActivityAt: string
}

export interface RoomPreview {
  id: string
  slug: string
  name: string
  description: string | null
  visibility: RoomVisibility
  genre: string | null
  hostNickname: string | null
  listenerCount: number
  maxParticipants: number
  currentTitle: string | null
}

export type ConnectionState = 'connecting' | 'connected' | 'reconnecting' | 'offline'

export type ListenerStatus = 'listening' | 'buffering' | 'paused' | 'idle' | 'blocked'

export interface PresenceMeta {
  userId: string
  onlineAt: string
  status?: ListenerStatus
  typing?: boolean
}
