import { expect, it } from 'vitest'
import { createStepPlayer } from './store'

it('keeps navigation within the lesson and remembers how far the learner reached', () => {
  const player = createStepPlayer(4)
  const { back, goToStep, next } = player.getState()

  back()
  expect(player.getState().stepIndex).toBe(0)

  goToStep(99)
  next()
  expect(player.getState().stepIndex).toBe(3)

  back()
  expect(player.getState()).toMatchObject({ stepIndex: 2, furthestStepIndex: 3 })
})
