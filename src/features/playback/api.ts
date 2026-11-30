import { callRpc } from '@/lib/supabase/rpc'
import { mapRoom } from '@/lib/supabase/mappers'
import { useRoomStore } from '@/stores/room-store'
import type { RoomRow } from '@/types/database'

export type PlaybackAction = 'play' | 'pause' | 'seek' | 'next' | 'previous' | 'play_item' | 'ended'

interface PlaybackResponse {
  room: RoomRow
  changed: boolean
}

/**
 * Asks the server to change the room's playback. The response carries the new
 * authoritative state, which we apply right away instead of waiting for the
 * broadcast (the store ignores whichever of the two arrives second).
 */
export async function updatePlayback(
  roomId: string,
  action: PlaybackAction,
  extra: { position?: number; itemId?: string } = {},
): Promise<void> {
  const res = await callRpc<PlaybackResponse>('update_playback', {
    p_room_id: roomId,
    p_action: action,
    p_position: extra.position ?? null,
    p_item_id: extra.itemId ?? null,
  })
  if (res?.room) useRoomStore.getState().setRoom(mapRoom(res.room))
}
