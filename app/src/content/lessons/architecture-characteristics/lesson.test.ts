import { expect, test } from 'vitest'
import { loadLesson } from '@/content/registry'
import { Lesson } from '@/content/schema/lesson'
import lesson from './lesson'

test('lesson 70 loads through the registry and conforms to the schema', async () => {
  expect(Lesson.parse(await loadLesson('architecture-characteristics'))).toEqual(lesson)
})
