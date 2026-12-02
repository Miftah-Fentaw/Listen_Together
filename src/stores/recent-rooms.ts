import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import type { RoomVisibility } from '@/types/domain'

export interface RecentRoom {
  slug: string
  name: string
  visibility: RoomVisibility
  visitedAt: number
}

const MAX = 6
/** Rooms close soon after everyone leaves, so older entries are dead links. */
export const RECENT_ROOM_TTL_MS = 24 * 60 * 60 * 1000

interface RecentRoomsStore {
  rooms: RecentRoom[]
  remember: (room: Omit<RecentRoom, 'visitedAt'>) => void
  forget: (slug: string) => void
}

/** Rooms this browser joined recently, for the My rooms page. Stored locally only. */
export const useRecentRooms = create<RecentRoomsStore>()(
  persist(
    (set) => ({
      rooms: [],
      remember: (room) =>
        set((s) => ({
          rooms: [{ ...room, visitedAt: Date.now() }, ...s.rooms.filter((r) => r.slug !== room.slug)].slice(0, MAX),
        })),
      forget: (slug) => set((s) => ({ rooms: s.rooms.filter((r) => r.slug !== slug) })),
    }),
    {
      name: 'lt.recent-rooms',
      storage: createJSONStorage(() => localStorage),
      version: 1,
    },
  ),
)
