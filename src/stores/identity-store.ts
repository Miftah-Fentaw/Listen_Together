import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { randomNickname } from '@/features/authentication/nickname'

interface IdentityStore {
  /** The nickname the visitor chose (null until they confirm one). */
  nickname: string | null
  /** A friendly suggestion shown before they pick. Stable per browser. */
  suggestion: string
  setNickname: (nickname: string) => void
  reroll: () => string
}

export const useIdentityStore = create<IdentityStore>()(
  persist(
    (set) => ({
      nickname: null,
      suggestion: randomNickname(),
      setNickname: (nickname) => set({ nickname }),
      reroll: () => {
        const suggestion = randomNickname()
        set({ suggestion })
        return suggestion
      },
    }),
    {
      name: 'lt.identity',
      storage: createJSONStorage(() => localStorage),
      version: 1,
    },
  ),
)
