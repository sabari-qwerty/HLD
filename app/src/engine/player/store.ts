import { createStore } from 'zustand/vanilla'

export function clampStepIndex(index: number, stepCount: number) {
  const integer = Number.isFinite(index) ? Math.trunc(index) : 0
  return Math.max(0, Math.min(integer, stepCount - 1))
}

export interface StepPlayerState {
  stepIndex: number
  furthestStepIndex: number
  paused: boolean
  replayKey: number
  goToStep: (index: number) => void
  back: () => void
  next: () => void
  togglePause: () => void
  replay: () => void
}

export function createStepPlayer(stepCount: number, initialStepIndex = 0) {
  const initialIndex = clampStepIndex(initialStepIndex, stepCount)

  return createStore<StepPlayerState>()((set, get) => ({
    stepIndex: initialIndex,
    furthestStepIndex: initialIndex,
    paused: false,
    replayKey: 0,
    goToStep: (index) =>
      set((state) => {
        const stepIndex = clampStepIndex(index, stepCount)
        if (stepIndex === state.stepIndex) return state

        return {
          stepIndex,
          furthestStepIndex: Math.max(state.furthestStepIndex, stepIndex),
        }
      }),
    back: () => get().goToStep(get().stepIndex - 1),
    next: () => get().goToStep(get().stepIndex + 1),
    togglePause: () => set((state) => ({ paused: !state.paused })),
    replay: () => set((state) => ({ paused: false, replayKey: state.replayKey + 1 })),
  }))
}
