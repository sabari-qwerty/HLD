import data from './curriculum.json'

export interface CurriculumLesson { num: number; title: string; slug: string; isNew: boolean }
export interface CurriculumModule { id: number; title: string; lessons: CurriculumLesson[] }

export const curriculum = data as CurriculumModule[]
export const allLessons = curriculum.flatMap((m) => m.lessons.map((l) => ({ ...l, moduleId: m.id, moduleTitle: m.title })))
export const findBySlug = (slug: string) => allLessons.find((l) => l.slug === slug)
