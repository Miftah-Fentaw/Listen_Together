import { create } from 'zustand'
import type { ChatMessage, ConnectionState, Participant, PresenceMeta, QueueItem, Room } from '@/types/domain'

const MAX_MESSAGES = 250

export type RoomExitReason = 'closed' | 'kicked' | 'removed' | 'left'

/** The room this tab is listening to. Survives navigation (mini-player). */
export interface ActiveRoom {
  roomId: string
  slug: string
  userId: string
}

export interface RoomSnapshot {
  room: Room
  participants: Participant[]
  queue: QueueItem[]
  messages: ChatMessage[]
}

interface RoomStore {
  active: ActiveRoom | null
  userId: string | null
  room: Room | null
  me: Participant | null
  participants: Participant[]
  queue: QueueItem[]
  messages: ChatMessage[]
  presence: Record<string, PresenceMeta>
  connection: ConnectionState
  exitReason: RoomExitReason | null
  /** We are ending the room right now: our own "room closed" isn't news to us. */
  ending: boolean

  /** Start (or keep) the listening session for a room. */
  startSession: (active: ActiveRoom) => void
  /** Stop listening: drops the session, player and realtime subscription. */
  endSession: () => void
  /** Pushes a partial presence payload (status, typing) to the room channel. */
  updatePresence: (patch: Record<string, unknown>) => void
  setPresenceUpdater: (fn: ((patch: Record<string, unknown>) => void) | null) => void
  hydrate: (snapshot: RoomSnapshot) => void
  setRoom: (room: Room) => void
  setParticipants: (participants: Participant[]) => void
  applyParticipantEvent: (op: 'INSERT' | 'UPDATE' | 'DELETE', participant: Participant) => void
  setQueue: (queue: QueueItem[]) => void
  addMessage: (message: ChatMessage) => void
  markMessageFailed: (id: string) => void
  removeMessage: (id: string) => void
  setPresence: (presence: Record<string, PresenceMeta>) => void
  setConnection: (connection: ConnectionState) => void
  setExitReason: (reason: RoomExitReason) => void
  setEnding: (ending: boolean) => void
  reset: () => void
}

const initialState = {
  active: null as ActiveRoom | null,
  userId: null as string | null,
  room: null,
  me: null,
  participants: [],
  queue: [],
  messages: [],
  presence: {},
  connection: 'connecting' as ConnectionState,
  exitReason: null,
  ending: false,
}

function sortParticipants(list: Participant[]): Participant[] {
  return [...list].sort((a, b) => {
    if (a.role !== b.role) return a.role === 'host' ? -1 : 1
    return a.joinedAt.localeCompare(b.joinedAt)
  })
}

function mergeMessages(existing: ChatMessage[], incoming: ChatMessage[]): ChatMessage[] {
  const byId = new Map(existing.map((m) => [m.id, m]))
  for (const m of incoming) byId.set(m.id, m)
  return [...byId.values()]
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .slice(-MAX_MESSAGES)
}

let presenceUpdater: ((patch: Record<string, unknown>) => void) | null = null

export const useRoomStore = create<RoomStore>((set, get) => ({
  ...initialState,

  startSession: (active) =>
    set((state) =>
      state.active?.roomId === active.roomId && state.active.userId === active.userId
        ? { active }
        : { ...initialState, active, userId: active.userId },
    ),

  endSession: () => set({ ...initialState }),

  updatePresence: (patch) => presenceUpdater?.(patch),
  setPresenceUpdater: (fn) => {
    presenceUpdater = fn
  },

  hydrate: ({ room, participants, queue, messages }) => {
    const { userId, messages: current } = get()
    const sorted = sortParticipants(participants)
    // Keep optimistic messages that the server has not echoed yet.
    const pending = current.filter((m) => m.pending || m.failed)
    set((state) => ({
      room: state.room && state.room.id === room.id && state.room.playbackVersion > room.playbackVersion ? state.room : room,
      participants: sorted,
      me: sorted.find((p) => p.userId === userId) ?? null,
      queue,
      messages: mergeMessages(messages, pending),
    }))
  },

  setRoom: (room) =>
    set((state) => {
      // Broadcasts and fetches can race; never go back to an older playback state.
      if (state.room && state.room.id === room.id && room.playbackVersion < state.room.playbackVersion) return state
      return { room }
    }),

  setParticipants: (participants) =>
    set((state) => {
      const sorted = sortParticipants(participants)
      return { participants: sorted, me: sorted.find((p) => p.userId === state.userId) ?? null }
    }),

  applyParticipantEvent: (op, participant) =>
    set((state) => {
      let list = state.participants.filter((p) => p.id !== participant.id)
      if (op !== 'DELETE') list.push(participant)
      // A host change demotes the previous host in a separate event; keep one host meanwhile.
      if (op !== 'DELETE' && participant.role === 'host') {
        list = list.map((p) => (p.id !== participant.id && p.role === 'host' ? { ...p, role: 'listener' } : p))
      }
      const sorted = sortParticipants(list)
      return { participants: sorted, me: sorted.find((p) => p.userId === state.userId) ?? null }
    }),

  setQueue: (queue) => set({ queue: [...queue].sort((a, b) => a.position - b.position) }),

  addMessage: (message) => set((state) => ({ messages: mergeMessages(state.messages, [message]) })),

  markMessageFailed: (id) =>
    set((state) => ({
      messages: state.messages.map((m) => (m.id === id ? { ...m, pending: false, failed: true } : m)),
    })),

  removeMessage: (id) => set((state) => ({ messages: state.messages.filter((m) => m.id !== id) })),

  setPresence: (presence) => set({ presence }),

  setConnection: (connection) => set({ connection }),

  // First reason wins: leaving voluntarily must not later read as being kicked.
  setExitReason: (exitReason) =>
    set((state) => (state.exitReason || (state.ending && exitReason !== 'left') ? state : { exitReason })),

  setEnding: (ending) => set({ ending }),

  reset: () => set({ ...initialState }),
}))

// ---------------------------------------------------------------------------
// Selectors
// ---------------------------------------------------------------------------

export const selectIsHost = (s: RoomStore) => s.me?.role === 'host'

/** Play, pause and seek: the host only. */
export const selectCanControl = (s: RoomStore) => s.me?.role === 'host'

/** Next / previous / play a queued track. */
export const selectCanSkip = (s: RoomStore) => s.me != null && (s.me.role === 'host' || s.room?.allowGuestSkip === true)

export const selectCanReorder = (s: RoomStore) =>
  s.me != null && (s.me.role === 'host' || s.room?.allowGuestReorder === true)

export const selectCanQueue = (s: RoomStore) => s.me != null && (s.me.role === 'host' || s.room?.allowGuestQueue === true)

export const selectOnlineCount = (s: RoomStore) =>
  s.participants.filter((p) => s.presence[p.userId] != null).length
