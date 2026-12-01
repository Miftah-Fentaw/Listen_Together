import type { JoinTarget } from '@/components/join/JoinRoomDialog'
import type { PublicRoomSummary } from '@/types/domain'

export function joinTarget(room: PublicRoomSummary): JoinTarget {
  return {
    name: room.name,
    slug: room.slug,
    listenerCount: room.listenerCount,
    maxParticipants: room.maxParticipants,
    hostNickname: room.hostNickname,
  }
}
