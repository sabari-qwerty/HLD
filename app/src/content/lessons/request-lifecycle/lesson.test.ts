import { expect, it } from 'vitest'
import { Lesson } from '@/content/schema/lesson'
import lesson from './lesson'

it('parses the request-lifecycle lesson', () => {
  expect(Lesson.parse(lesson)).toEqual(lesson)
})
