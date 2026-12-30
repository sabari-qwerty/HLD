import { expect, test } from 'vitest'
import { Lesson } from '@/content/schema/lesson'
import lesson from './lesson'

test('the-three-goals matches the lesson contract', () => {
  expect(Lesson.parse(lesson).slug).toBe('the-three-goals')
})
