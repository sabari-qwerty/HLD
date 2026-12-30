import { describe, expect, it } from 'vitest'
import { Lesson } from '@/content/schema/lesson'
import lesson from './lesson'

describe('encoding-schema-evolution lesson', () => {
  it('matches the lesson contract', () => {
    expect(() => Lesson.parse(lesson)).not.toThrow()
  })
})
