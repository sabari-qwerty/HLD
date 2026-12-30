import { createContext, useContext } from 'react'

export interface DiagramPlayback {
  paused: boolean
  replayKey: number
}

export const DiagramPlaybackContext = createContext<DiagramPlayback>({ paused: false, replayKey: 0 })

/** Read this inside the injected diagram component to control packet playback. */
export function useDiagramPlayback() {
  return useContext(DiagramPlaybackContext)
}
