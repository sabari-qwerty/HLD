import { expect, test } from 'vitest'
import { loadLesson } from '@/content/registry'
import { Lesson } from '@/content/schema/lesson'
import lesson from './lesson'

test('lesson 72 loads through the registry and conforms to the schema', async () => {
  expect(Lesson.parse(await loadLesson('monolithic-styles'))).toEqual(lesson)
})
