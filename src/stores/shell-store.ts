import { create } from 'zustand'

interface ShellStore {
  /** The right-hand column; the room page portals its chat into it. */
  rightPanel: HTMLElement | null
  setRightPanel: (el: HTMLElement | null) => void
}

export const useShellStore = create<ShellStore>((set) => ({
  rightPanel: null,
  setRightPanel: (rightPanel) => set({ rightPanel }),
}))
