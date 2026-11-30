import type {
  MessageRow,
  ParticipantRow,
  PublicRoomRow,
  QueueItemRow,
  RoomPreviewRow,
  RoomRow,
} from '@/types/database'
import type {
  ChatMessage,
  Participant,
  PlaybackState,
  PublicRoomSummary,
  QueueItem,
  Room,
  RoomPreview,
} from '@/types/domain'

export function mapRoom(row: RoomRow): Room {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    visibility: row.visibility,
    genre: row.genre ?? null,
    maxParticipants: row.max_participants,
    allowGuestQueue: row.allow_guest_queue,
    allowGuestReorder: Boolean(row.allow_guest_reorder),
    allowGuestSkip: Boolean(row.allow_guest_skip),
    chatEnabled: row.chat_enabled ?? true,
    slowModeSeconds: Number(row.slow_mode_seconds) || 0,
    currentItemId: row.current_item_id,
    currentVideoId: row.current_video_id,
    playbackStatus: row.playback_status,
    playbackPosition: Number(row.playback_position) || 0,
    playbackUpdatedAt: Date.parse(row.playback_updated_at),
    playbackVersion: Number(row.playback_version) || 0,
    createdAt: row.created_at,
    lastActivityAt: row.last_activity_at,
  }
}

export function mapParticipant(row: ParticipantRow): Participant {
  return {
    id: row.id,
    roomId: row.room_id,
    userId: row.user_id,
    nickname: row.nickname,
    role: row.role,
    chatMuted: Boolean(row.chat_muted),
    joinedAt: row.joined_at,
    lastSeenAt: row.last_seen_at,
  }
}

export function mapQueueItem(row: QueueItemRow): QueueItem {
  return {
    id: row.id,
    roomId: row.room_id,
    videoId: row.video_id,
    title: row.title,
    artist: row.artist,
    thumbnailUrl: row.thumbnail_url,
    durationSeconds: row.duration_seconds,
    addedBy: row.added_by,
    addedByNickname: row.added_by_nickname,
    position: row.position,
    createdAt: row.created_at,
  }
}

export function mapMessage(row: MessageRow): ChatMessage {
  return {
    id: row.id,
    roomId: row.room_id,
    participantId: row.participant_id,
    userId: row.user_id,
    kind: row.kind,
    nickname: row.nickname,
    content: row.content,
    meta: (row.meta ?? {}) as ChatMessage['meta'],
    createdAt: row.created_at,
  }
}

export function mapPublicRoom(row: PublicRoomRow): PublicRoomSummary {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    genre: row.genre ?? null,
    hostNickname: row.host_nickname,
    hostUserId: row.host_user_id ?? null,
    listenerPreview: (row.listener_preview ?? []).map((l) => ({ nickname: l.nickname, userId: l.user_id })),
    listenerCount: Number(row.listener_count) || 0,
    maxParticipants: row.max_participants,
    playbackStatus: row.playback_status,
    currentVideoId: row.current_video_id,
    currentTitle: row.current_title,
    currentArtist: row.current_artist,
    currentThumbnailUrl: row.current_thumbnail_url,
    createdAt: row.created_at,
    lastActivityAt: row.last_activity_at,
  }
}

export function mapRoomPreview(row: RoomPreviewRow): RoomPreview {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    visibility: row.visibility ?? 'public',
    genre: row.genre ?? null,
    hostNickname: row.host_nickname,
    listenerCount: Number(row.listener_count) || 0,
    maxParticipants: row.max_participants,
    currentTitle: row.current_title,
  }
}

export function playbackFromRoom(room: Room): PlaybackState {
  return {
    itemId: room.currentItemId,
    videoId: room.currentVideoId,
    status: room.playbackStatus,
    position: room.playbackPosition,
    updatedAt: room.playbackUpdatedAt,
    version: room.playbackVersion,
  }
}
