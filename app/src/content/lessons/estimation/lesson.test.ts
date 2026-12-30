import { expect, test } from 'vitest'
import { Lesson } from '@/content/schema/lesson'
import lesson from './lesson'

test('estimation matches the lesson contract', () => {
  expect(Lesson.parse(lesson).slug).toBe('estimation')
})
