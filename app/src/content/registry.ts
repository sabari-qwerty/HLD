/**
 * Lesson registry. Lessons are auto-discovered: any file at
 * src/content/lessons/<slug>/lesson.ts default-exporting a Lesson is picked up.
 * Lessons without content still appear in the sidebar as "Coming soon".
 */
import type { Lesson } from './schema/lesson'

const modules = import.meta.glob<{ default: Lesson }>('./lessons/*/lesson.ts')

export const availableSlugs = Object.keys(modules).map((p) => p.split('/')[2])

export async function loadLesson(slug: string): Promise<Lesson | null> {
  const key = `./lessons/${slug}/lesson.ts`
  const mod = modules[key]
  return mod ? (await mod()).default : null
}
