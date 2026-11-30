import { callRpc } from '@/lib/supabase/rpc'
import { mapQueueItem, mapRoom } from '@/lib/supabase/mappers'
import { useRoomStore } from '@/stores/room-store'
import type { QueueItemRow, RoomRow } from '@/types/database'
import type { QueueItem } from '@/types/domain'

export async function addTrack(roomId: string, url: string): Promise<QueueItem> {
  const res = await callRpc<{ item: QueueItemRow; room: RoomRow }>('queue_add', { p_room_id: roomId, p_url: url })
  useRoomStore.getState().setRoom(mapRoom(res.room))
  return mapQueueItem(res.item)
}

export async function removeTrack(roomId: string, itemId: string): Promise<void> {
  const res = await callRpc<{ room: RoomRow }>('queue_remove', { p_room_id: roomId, p_item_id: itemId })
  if (res?.room) useRoomStore.getState().setRoom(mapRoom(res.room))
}

export async function reorderQueue(roomId: string, itemIds: string[]): Promise<void> {
  await callRpc('queue_reorder', { p_room_id: roomId, p_item_ids: itemIds })
}

/** Splits the ordered queue into played history, the current track and what's next. */
export function splitQueue(queue: QueueItem[], currentItemId: string | null) {
  const index = currentItemId ? queue.findIndex((q) => q.id === currentItemId) : -1
  if (index === -1) return { history: [] as QueueItem[], current: null, upcoming: queue }
  return { history: queue.slice(0, index), current: queue[index], upcoming: queue.slice(index + 1) }
}
