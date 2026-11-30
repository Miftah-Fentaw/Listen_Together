import { ensureSession } from '@/features/authentication/session'
import { getSupabase } from '@/lib/supabase/client'
import { callRpc } from '@/lib/supabase/rpc'
import {
  mapMessage,
  mapParticipant,
  mapPublicRoom,
  mapQueueItem,
  mapRoom,
  mapRoomPreview,
} from '@/lib/supabase/mappers'
import type { RoomSnapshot } from '@/stores/room-store'
import {
  MESSAGE_COLUMNS,
  PARTICIPANT_COLUMNS,
  QUEUE_COLUMNS,
  ROOM_COLUMNS,
  type MessageRow,
  type ParticipantRow,
  type PublicRoomRow,
  type QueueItemRow,
  type RoomPreviewRow,
  type RoomRow,
} from '@/types/database'
import type {
  Participant,
  PublicRoomSummary,
  QueueItem,
  Room,
  RoomPreview,
  RoomVisibility,
} from '@/types/domain'

// ---------------------------------------------------------------------------
// Reads (RLS decides what is visible)
// ---------------------------------------------------------------------------

export type RoomSort = 'popular' | 'recent' | 'newest'

export async function listPublicRooms(params: {
  search?: string
  sort?: RoomSort
  activeOnly?: boolean
  limit?: number
  genre?: string | null
}): Promise<PublicRoomSummary[]> {
  const { data, error } = await getSupabase().rpc('list_public_rooms', {
    p_search: params.search?.trim() || null,
    p_sort: params.sort ?? 'popular',
    p_active_only: params.activeOnly ?? true,
    p_limit: params.limit ?? 24,
    p_genre: params.genre ?? null,
  })
  if (error) throw new Error('Could not load rooms.')
  return ((data ?? []) as PublicRoomRow[]).map(mapPublicRoom)
}

export async function getPublicRoom(slug: string): Promise<RoomPreview | null> {
  const { data, error } = await getSupabase().rpc('get_public_room', { p_slug: slug })
  if (error) throw new Error('Could not load this room.')
  const row = (data as RoomPreviewRow[] | null)?.[0]
  return row ? mapRoomPreview({ ...row, visibility: 'public' }) : null
}

/** Returns the room if it is public or the caller is a member; null otherwise. */
export async function fetchRoomBySlug(slug: string): Promise<Room | null> {
  const { data, error } = await getSupabase().from('rooms').select(ROOM_COLUMNS).eq('slug', slug).maybeSingle()
  if (error) throw new Error('Could not load this room.')
  return data ? mapRoom(data as unknown as RoomRow) : null
}

export async function fetchRoom(roomId: string): Promise<Room | null> {
  const { data, error } = await getSupabase().from('rooms').select(ROOM_COLUMNS).eq('id', roomId).maybeSingle()
  if (error) throw new Error('Could not load this room.')
  return data ? mapRoom(data as unknown as RoomRow) : null
}

export async function fetchMembership(roomId: string, userId: string): Promise<Participant | null> {
  const { data, error } = await getSupabase()
    .from('participants')
    .select(PARTICIPANT_COLUMNS)
    .eq('room_id', roomId)
    .eq('user_id', userId)
    .maybeSingle()
  if (error) throw new Error('Could not check your membership.')
  return data ? mapParticipant(data as unknown as ParticipantRow) : null
}

export async function fetchParticipants(roomId: string): Promise<Participant[]> {
  const { data, error } = await getSupabase()
    .from('participants')
    .select(PARTICIPANT_COLUMNS)
    .eq('room_id', roomId)
    .order('joined_at')
  if (error) throw new Error('Could not load listeners.')
  return ((data ?? []) as unknown as ParticipantRow[]).map(mapParticipant)
}

export async function fetchQueue(roomId: string): Promise<QueueItem[]> {
  const { data, error } = await getSupabase()
    .from('queue_items')
    .select(QUEUE_COLUMNS)
    .eq('room_id', roomId)
    .order('position')
  if (error) throw new Error('Could not load the queue.')
  return ((data ?? []) as unknown as QueueItemRow[]).map(mapQueueItem)
}

export async function fetchRecentMessages(roomId: string, limit = 80) {
  const { data, error } = await getSupabase()
    .from('messages')
    .select(MESSAGE_COLUMNS)
    .eq('room_id', roomId)
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) throw new Error('Could not load chat.')
  return ((data ?? []) as unknown as MessageRow[]).map(mapMessage).reverse()
}

export async function loadRoomSnapshot(roomId: string): Promise<RoomSnapshot | null> {
  const [room, participants, queue, messages] = await Promise.all([
    fetchRoom(roomId),
    fetchParticipants(roomId),
    fetchQueue(roomId),
    fetchRecentMessages(roomId),
  ])
  if (!room) return null
  return { room, participants, queue, messages }
}

// ---------------------------------------------------------------------------
// Writes (database RPCs that check permissions server-side)
// ---------------------------------------------------------------------------

interface MembershipResponse {
  room: RoomRow
  participant: ParticipantRow
  inviteCode: string | null
  is_new?: boolean
}

export interface MembershipResult {
  room: Room
  participant: Participant
  inviteCode: string | null
}

function toMembership(res: MembershipResponse): MembershipResult {
  return { room: mapRoom(res.room), participant: mapParticipant(res.participant), inviteCode: res.inviteCode }
}

export async function createRoom(input: {
  name: string
  description?: string
  visibility: RoomVisibility
  nickname: string
  maxParticipants?: number
  genre?: string | null
}): Promise<MembershipResult> {
  await ensureSession()
  return toMembership(
    await callRpc<MembershipResponse>('create_room', {
      p_name: input.name,
      p_visibility: input.visibility,
      p_nickname: input.nickname,
      p_description: input.description ?? null,
      p_max_participants: input.maxParticipants ?? 50,
      p_genre: input.genre ?? null,
    }),
  )
}

export async function joinRoom(input: { slug?: string; code?: string; nickname: string }): Promise<MembershipResult> {
  await ensureSession()
  return toMembership(
    await callRpc<MembershipResponse>('join_room', {
      p_nickname: input.nickname,
      p_slug: input.slug ?? null,
      p_code: input.code ?? null,
    }),
  )
}

export async function validateInvitation(code: string): Promise<{ room: RoomPreview; inviteCode: string | null }> {
  const res = await callRpc<{ room: RoomPreviewRow; inviteCode: string | null }>('preview_invite', { p_code: code })
  return { room: mapRoomPreview(res.room), inviteCode: res.inviteCode }
}

export interface RoomSettingsInput {
  name?: string
  description?: string | null
  genre?: string | null
  maxParticipants?: number
  allowGuestQueue?: boolean
  allowGuestReorder?: boolean
  allowGuestSkip?: boolean
  chatEnabled?: boolean
  slowModeSeconds?: number
  visibility?: RoomVisibility
}

export async function updateRoomSettings(
  roomId: string,
  settings: RoomSettingsInput,
): Promise<{ room: Room; inviteCode: string | null }> {
  const res = await callRpc<{ room: RoomRow; inviteCode: string | null }>('update_room', {
    p_room_id: roomId,
    p_settings: settings,
  })
  return { room: mapRoom(res.room), inviteCode: res.inviteCode }
}

export async function rotateInvite(roomId: string): Promise<string> {
  const res = await callRpc<{ inviteCode: string }>('rotate_invite', { p_room_id: roomId })
  return res.inviteCode
}

export async function closeRoom(roomId: string): Promise<void> {
  await callRpc('close_room', { p_room_id: roomId })
}
