import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PROGRESS_KEY, useProgressStore, useProgressSummary } from '..'

const state = () => useProgressStore.getState()
const saved = () => JSON.parse(localStorage.getItem(PROGRESS_KEY)!).state

async function restore(value: string) {
  localStorage.setItem(PROGRESS_KEY, value)
  await useProgressStore.persist.rehydrate()
}

beforeEach(() => {
  state().reset()
  localStorage.clear()
})
afterEach(() => {
  vi.restoreAllMocks()
})

describe('progress store', () => {
  it('remembers visited steps and the current step, and saves them', () => {
    state().visitStep('estimation', 3)
    state().visitStep('estimation', 1)
    state().visitStep('estimation', 3)

    expect(state().visited.estimation).toEqual([1, 3])
    expect(state().currentStep.estimation).toBe(3)
    expect(saved().last).toEqual({ slug: 'estimation', step: 3 })
    expect(saved().visited.estimation).toEqual([1, 3])
  })

  it('ignores step numbers that are not positive integers', () => {
    for (const step of [0, -1, 1.5, NaN]) state().visitStep('estimation', step)
    expect(state().last).toBeNull()
  })

  it('marks lessons complete and incomplete without duplicates', () => {
    state().setCompleted('estimation', true)
    state().setCompleted('estimation', true)
    expect(saved().completed).toEqual(['estimation'])

    state().setCompleted('estimation', false)
    expect(saved().completed).toEqual([])
  })

  it('saves quiz scores', () => {
    state().recordQuiz('estimation', 2, 3)
    expect(saved().quiz.estimation).toEqual({ score: 2, total: 3 })
  })

  it('restores saved progress, dropping only the fields that are broken', async () => {
    await restore(JSON.stringify({ version: 1, state: { completed: ['estimation'], visited: 'nonsense' } }))
    expect(state().completed).toEqual(['estimation'])
    expect(state().visited).toEqual({})
  })

  it.each(['not json', 'null', '{"version":1,"state":null}'])('survives a corrupt save: %s', async (value) => {
    await restore(value)
    expect(state().completed).toEqual([])
    state().visitStep('estimation', 1)
    expect(state().currentStep.estimation).toBe(1)
  })

  it('keeps working when storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    state().setCompleted('estimation', true)
    expect(state().completed).toEqual(['estimation'])
  })

  it('summarises completed lessons, ignoring slugs that left the curriculum', () => {
    const { result } = renderHook(() => useProgressSummary())
    act(() => {
      state().setCompleted('estimation', true)
      state().setCompleted('removed-lesson', true)
    })
    expect(result.current.done).toBe(1)
    expect(result.current.total).toBe(117)
    expect(result.current.completedSlugs.has('estimation')).toBe(true)
  })
})
