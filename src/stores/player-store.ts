import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'

/** Local, per-device audio preferences. Never synced to other listeners. */
interface PlayerPrefsStore {
  volume: number
  muted: boolean
  setVolume: (volume: number) => void
  setMuted: (muted: boolean) => void
}

export const usePlayerPrefs = create<PlayerPrefsStore>()(
  persist(
    (set) => ({
      volume: 80,
      muted: false,
      setVolume: (volume) => set({ volume: Math.max(0, Math.min(100, Math.round(volume))), muted: volume === 0 }),
      setMuted: (muted) => set({ muted }),
    }),
    { name: 'lt.player', storage: createJSONStorage(() => localStorage) },
  ),
)
