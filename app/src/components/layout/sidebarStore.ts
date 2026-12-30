import { create } from 'zustand'

interface SidebarState {
  /** Explicit open/closed choice per module id; kept while moving between pages. */
  open: Record<number, boolean>
  setOpen: (moduleId: number, open: boolean) => void
}

export const useSidebarStore = create<SidebarState>()((set) => ({
  open: {},
  setOpen: (moduleId, open) => set((s) => ({ open: { ...s.open, [moduleId]: open } })),
}))
