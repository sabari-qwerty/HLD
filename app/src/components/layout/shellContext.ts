import { createContext } from 'react'

export interface Shell {
  onOpenSearch: () => void
}

export const ShellContext = createContext<Shell>({ onOpenSearch: () => {} })
