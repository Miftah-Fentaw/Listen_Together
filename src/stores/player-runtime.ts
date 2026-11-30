import { create } from 'zustand'

export type PlayerStatus =
  | 'idle' // nothing queued / queue finished
  | 'loading' // player or track loading
  | 'playing' // playing and in sync
  | 'buffering'
  | 'paused' // room is paused
  | 'blocked' // browser needs a tap before audio can play
  | 'unavailable' // YouTube player could not load (blocker, network)
  | 'error' // current video cannot be played

export interface PlayerActions {
  togglePlay: () => void
  seek: (seconds: number) => void
  seekBy: (delta: number) => void
  next: () => void
  previous: () => void
  playItem: (itemId: string) => void
  /** Call from a click/tap to satisfy autoplay rules. */
  resume: () => void
  retryPlayer: () => void
  toggleMute: () => void
}

interface PlayerRuntime {
  status: PlayerStatus
  position: number
  duration: number
  /** Smoothed difference between this player and the room clock. */
  driftMs: number | null
  busy: boolean
  errorMessage: string | null
  actions: PlayerActions | null
  set: (patch: Partial<Omit<PlayerRuntime, 'set'>>) => void
  reset: () => void
}

const initial = {
  status: 'idle' as PlayerStatus,
  position: 0,
  duration: 0,
  driftMs: null,
  busy: false,
  errorMessage: null,
  actions: null,
}

/** Live player state shared by the room page and the mini-player. Not persisted. */
export const usePlayerRuntime = create<PlayerRuntime>((set) => ({
  ...initial,
  set: (patch) => set(patch),
  reset: () => set({ ...initial }),
}))

interface PlayerSlotStore {
  /** The element on the room page the video should cover; null → mini-player. */
  slot: HTMLElement | null
  setSlot: (slot: HTMLElement | null) => void
}

export const usePlayerSlot = create<PlayerSlotStore>((set) => ({
  slot: null,
  setSlot: (slot) => set({ slot }),
}))
