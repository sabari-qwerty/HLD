import { expect, test } from 'vitest'
import { loadLesson } from '@/content/registry'
import { Lesson } from '@/content/schema/lesson'
import lesson from './lesson'

test('lesson s3-like-object-storage loads through the registry and conforms to the schema', async () => {
  expect(Lesson.parse(await loadLesson('s3-like-object-storage'))).toEqual(lesson)
})
