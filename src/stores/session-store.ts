import { create } from 'zustand'

type SessionStatus = 'idle' | 'loading' | 'ready' | 'error'

interface SessionStore {
  userId: string | null
  status: SessionStatus
  setUser: (userId: string | null) => void
  setStatus: (status: SessionStatus) => void
}

export const useSessionStore = create<SessionStore>((set) => ({
  userId: null,
  status: 'idle',
  setUser: (userId) => set({ userId, status: userId ? 'ready' : 'idle' }),
  setStatus: (status) => set({ status }),
}))
